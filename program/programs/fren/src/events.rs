use anchor_lang::prelude::*;

#[event]
pub struct VaultCreated {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub guardian: Pubkey,
    pub recovery: Pubkey,
    pub delay_secs: i64,
    pub vault_id: u64,
    pub created_ts: i64,
}

#[event]
pub struct Deposited {
    pub vault: Pubkey,
    pub depositor: Pubkey,
    pub amount: u64,
}

#[event]
pub struct WithdrawRequested {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
    pub destination: Pubkey,
    pub unlock_ts: i64,
    pub request_nonce: u64,
}

#[event]
pub struct Cancelled {
    pub vault: Pubkey,
    pub authority: Pubkey,
    pub amount: u64,
    pub destination: Pubkey,
}

#[event]
pub struct Executed {
    pub vault: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
}

#[event]
pub struct Rescued {
    pub vault: Pubkey,
    pub guardian: Pubkey,
    pub recovery: Pubkey,
    pub amount: u64,
}

#[event]
pub struct Approved {
    pub vault: Pubkey,
    pub guardian: Pubkey,
    pub amount: u64,
    pub destination: Pubkey,
    pub unlock_ts: i64,
    pub request_nonce: u64,
}
