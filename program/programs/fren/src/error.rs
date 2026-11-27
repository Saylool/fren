use anchor_lang::prelude::*;

#[error_code]
pub enum FrenError {
    #[msg("The withdrawal delay has not elapsed.")]
    NotYetUnlocked,
    #[msg("The vault has no pending withdrawal.")]
    NoPendingRequest,
    #[msg("The vault already has a pending withdrawal.")]
    PendingExists,
    #[msg("The signer is not authorized for this action.")]
    Unauthorized,
    #[msg("The vault has insufficient withdrawable lamports.")]
    InsufficientFunds,
    #[msg("The delay must be between 10 seconds and 30 days.")]
    InvalidDelay,
    #[msg("The guardian must differ from the owner, the vault, and the default address.")]
    InvalidGuardian,
    #[msg("The destination does not match the pending withdrawal.")]
    DestinationMismatch,
    #[msg("The recovery account does not match the vault's recovery address.")]
    RecoveryMismatch,
    #[msg("The recovery address must differ from the owner, the vault, and the default address.")]
    InvalidRecovery,
    #[msg("The amount must be greater than zero.")]
    InvalidAmount,
    #[msg("The withdrawal destination must differ from the vault.")]
    InvalidDestination,
    #[msg("The lamport, timestamp, or request nonce calculation overflowed.")]
    ArithmeticOverflow,
    #[msg("The approval nonce does not match the pending withdrawal.")]
    StaleApproval,
}
