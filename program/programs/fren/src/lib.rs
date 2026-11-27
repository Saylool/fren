use anchor_lang::{prelude::*, system_program};

mod error;
mod events;
mod state;

use error::FrenError;
pub use events::*;
pub use state::{Pending, Vault, MAX_DELAY_SECS, MIN_DELAY_SECS, VAULT_SEED};

declare_id!("BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s");

#[program]
pub mod fren {
    use super::*;

    /// Opens a SOL vault with an immutable guardian, recovery address, and delay.
    pub fn init_vault(
        ctx: Context<InitVault>,
        vault_id: u64,
        guardian: Pubkey,
        recovery: Pubkey,
        delay_secs: i64,
    ) -> Result<()> {
        let owner = ctx.accounts.owner.key();
        let vault = &mut ctx.accounts.vault;
        require_keys_neq!(guardian, owner, FrenError::InvalidGuardian);
        require_keys_neq!(guardian, vault.key(), FrenError::InvalidGuardian);
        require_keys_neq!(guardian, Pubkey::default(), FrenError::InvalidGuardian);
        require_keys_neq!(recovery, owner, FrenError::InvalidRecovery);
        require_keys_neq!(recovery, vault.key(), FrenError::InvalidRecovery);
        require_keys_neq!(recovery, Pubkey::default(), FrenError::InvalidRecovery);
        require!(
            (MIN_DELAY_SECS..=MAX_DELAY_SECS).contains(&delay_secs),
            FrenError::InvalidDelay
        );

        let created_ts = Clock::get()?.unix_timestamp;
        vault.set_inner(Vault {
            owner,
            guardian,
            recovery,
            delay_secs,
            vault_id,
            bump: ctx.bumps.vault,
            pending: None,
            created_ts,
            request_nonce: 0,
        });
        emit!(VaultCreated {
            vault: vault.key(),
            owner,
            guardian,
            recovery,
            delay_secs,
            vault_id,
            created_ts,
        });
        Ok(())
    }

    /// Deposits SOL from a signer. Plain System Program transfers also work.
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        require_gt!(amount, 0, FrenError::InvalidAmount);
        system_program::transfer(
            CpiContext::new(
                system_program::ID,
                system_program::Transfer {
                    from: ctx.accounts.depositor.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            amount,
        )?;
        emit!(Deposited {
            vault: ctx.accounts.vault.key(),
            depositor: ctx.accounts.depositor.key(),
            amount,
        });
        Ok(())
    }

    /// Queues the owner's withdrawal for execution after the vault delay.
    pub fn request_withdraw(
        ctx: Context<RequestWithdraw>,
        amount: u64,
        destination: Pubkey,
    ) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        require!(vault.pending.is_none(), FrenError::PendingExists);
        require_gt!(amount, 0, FrenError::InvalidAmount);
        require_keys_neq!(destination, vault.key(), FrenError::InvalidDestination);
        require_gte!(
            withdrawable(&vault.to_account_info())?,
            amount,
            FrenError::InsufficientFunds
        );

        let unlock_ts = Clock::get()?
            .unix_timestamp
            .checked_add(vault.delay_secs)
            .ok_or(FrenError::ArithmeticOverflow)?;
        let request_nonce = vault
            .request_nonce
            .checked_add(1)
            .ok_or(FrenError::ArithmeticOverflow)?;
        vault.request_nonce = request_nonce;
        vault.pending = Some(Pending {
            amount,
            destination,
            unlock_ts,
            approved: false,
            request_nonce,
        });
        emit!(WithdrawRequested {
            vault: vault.key(),
            owner: vault.owner,
            amount,
            destination,
            unlock_ts,
            request_nonce,
        });
        Ok(())
    }

    /// Clears the pending request when signed by the owner or guardian.
    pub fn cancel(ctx: Context<VaultAuthority>) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        let authority = ctx.accounts.authority.key();
        require!(
            authority == vault.owner || authority == vault.guardian,
            FrenError::Unauthorized
        );
        let pending = vault.pending.take().ok_or(FrenError::NoPendingRequest)?;
        emit!(Cancelled {
            vault: vault.key(),
            authority,
            amount: pending.amount,
            destination: pending.destination,
        });
        Ok(())
    }

    /// Sends a matured or guardian-approved withdrawal to its recorded destination.
    pub fn execute(ctx: Context<Execute>) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        let pending = vault.pending.ok_or(FrenError::NoPendingRequest)?;
        require_keys_eq!(
            ctx.accounts.destination.key(),
            pending.destination,
            FrenError::DestinationMismatch
        );
        require!(
            pending.approved || Clock::get()?.unix_timestamp >= pending.unlock_ts,
            FrenError::NotYetUnlocked
        );

        let vault_info = vault.to_account_info();
        require_gte!(
            withdrawable(&vault_info)?,
            pending.amount,
            FrenError::InsufficientFunds
        );
        move_lamports(
            &vault_info,
            &ctx.accounts.destination.to_account_info(),
            pending.amount,
        )?;
        vault.pending = None;
        emit!(Executed {
            vault: vault.key(),
            destination: pending.destination,
            amount: pending.amount,
        });
        Ok(())
    }

    /// Sends all withdrawable SOL to the recovery address and leaves the vault open.
    pub fn rescue(ctx: Context<Rescue>) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        let vault_info = vault.to_account_info();
        let amount = withdrawable(&vault_info)?;
        move_lamports(
            &vault_info,
            &ctx.accounts.recovery.to_account_info(),
            amount,
        )?;
        vault.pending = None;
        emit!(Rescued {
            vault: vault.key(),
            guardian: ctx.accounts.guardian.key(),
            recovery: vault.recovery,
            amount,
        });
        Ok(())
    }

    /// Lets the guardian release the pending withdrawal identified by `expected_nonce`.
    pub fn approve(ctx: Context<VaultAuthority>, expected_nonce: u64) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        let vault_key = vault.key();
        let authority = ctx.accounts.authority.key();
        require_keys_eq!(authority, vault.guardian, FrenError::Unauthorized);
        let pending = vault.pending.as_mut().ok_or(FrenError::NoPendingRequest)?;
        require_eq!(
            pending.request_nonce,
            expected_nonce,
            FrenError::StaleApproval
        );
        pending.approved = true;
        emit!(Approved {
            vault: vault_key,
            guardian: authority,
            amount: pending.amount,
            destination: pending.destination,
            unlock_ts: pending.unlock_ts,
            request_nonce: pending.request_nonce,
        });
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(vault_id: u64)]
pub struct InitVault<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        init,
        payer = owner,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, owner.key().as_ref(), &vault_id.to_le_bytes()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub depositor: Signer<'info>,
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), &vault.vault_id.to_le_bytes()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RequestWithdraw<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), &vault.vault_id.to_le_bytes()],
        bump = vault.bump,
        has_one = owner @ FrenError::Unauthorized
    )]
    pub vault: Account<'info, Vault>,
}

#[derive(Accounts)]
pub struct VaultAuthority<'info> {
    pub authority: Signer<'info>,
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), &vault.vault_id.to_le_bytes()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
}

#[derive(Accounts)]
pub struct Execute<'info> {
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), &vault.vault_id.to_le_bytes()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    /// CHECK: The handler matches this writable account to the pending destination.
    #[account(mut)]
    pub destination: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Rescue<'info> {
    pub guardian: Signer<'info>,
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), &vault.vault_id.to_le_bytes()],
        bump = vault.bump,
        has_one = guardian @ FrenError::Unauthorized,
        has_one = recovery @ FrenError::RecoveryMismatch
    )]
    pub vault: Account<'info, Vault>,
    /// CHECK: The vault's has_one constraint matches the recorded recovery address.
    #[account(mut)]
    pub recovery: UncheckedAccount<'info>,
}

fn withdrawable(vault: &AccountInfo<'_>) -> Result<u64> {
    let rent_floor = Rent::get()?.minimum_balance(vault.data_len());
    vault
        .lamports()
        .checked_sub(rent_floor)
        .ok_or_else(|| error!(FrenError::InsufficientFunds))
}

// Only the program-owned vault is debited, and the caller checks the rent floor.
fn move_lamports(vault: &AccountInfo<'_>, recipient: &AccountInfo<'_>, amount: u64) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let mut vault_lamports = vault.try_borrow_mut_lamports()?;
    let mut recipient_lamports = recipient.try_borrow_mut_lamports()?;
    let balance = (**vault_lamports)
        .checked_sub(amount)
        .ok_or(FrenError::InsufficientFunds)?;
    let recipient_balance = (**recipient_lamports)
        .checked_add(amount)
        .ok_or(FrenError::ArithmeticOverflow)?;

    **vault_lamports = balance;
    **recipient_lamports = recipient_balance;
    Ok(())
}
