use anchor_lang::prelude::*;

pub const VAULT_SEED: &[u8] = b"vault";
pub const MIN_DELAY_SECS: i64 = 10;
pub const MAX_DELAY_SECS: i64 = 30 * 24 * 60 * 60;

/// A vault holds SOL in its own lamports above the rent-exempt minimum.
#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub owner: Pubkey,
    pub guardian: Pubkey,
    pub recovery: Pubkey,
    pub delay_secs: i64,
    pub vault_id: u64,
    pub bump: u8,
    pub pending: Option<Pending>,
    pub created_ts: i64,
    /// Last issued withdrawal nonce. Zero means no request has been created yet.
    pub request_nonce: u64,
}

/// The single outstanding withdrawal, including any guardian approval.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct Pending {
    pub amount: u64,
    pub destination: Pubkey,
    pub unlock_ts: i64,
    pub approved: bool,
    pub request_nonce: u64,
}
