use std::{fs, path::Path, sync::OnceLock};

use anchor_lang::{
    prelude::{Clock, Pubkey},
    solana_program::{instruction::Instruction, system_instruction, system_program},
    AccountDeserialize, Event, InstructionData, ToAccountMetas,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use fren::{
    accounts, instruction, Approved, Cancelled, Deposited, Executed, Rescued, Vault, VaultCreated,
    WithdrawRequested, MAX_DELAY_SECS, MIN_DELAY_SECS, VAULT_SEED,
};
use litesvm::{
    types::{TransactionMetadata, TransactionResult},
    LiteSVM,
};
use solana_instruction_error::InstructionError;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use solana_transaction_error::TransactionError;

const START_TS: i64 = 1_800_000_000;
const VAULT_ID: u64 = 0x0102_0304_0506_0708;
const FUNDS: u64 = 10_000_000;

fn program_bytes() -> &'static [u8] {
    static PROGRAM: OnceLock<Vec<u8>> = OnceLock::new();
    PROGRAM.get_or_init(|| {
        let artifact = Path::new(env!("CARGO_TARGET_TMPDIR")).join("../deploy/fren.so");
        let rebuild = "Run `anchor build` from program/ before `cargo test --locked`.";
        let built_at = fs::metadata(&artifact)
            .and_then(|metadata| metadata.modified())
            .unwrap_or_else(|err| panic!("Cannot stat {}: {err}. {rebuild}", artifact.display()));
        let program_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
        let mut inputs = vec![program_dir.join("src"), program_dir.join("Cargo.toml")];
        while let Some(input) = inputs.pop() {
            let metadata = fs::metadata(&input)
                .unwrap_or_else(|err| panic!("Cannot stat {}: {err}", input.display()));
            if metadata.is_dir() {
                inputs.extend(
                    fs::read_dir(&input)
                        .unwrap()
                        .map(|entry| entry.unwrap().path()),
                );
            } else {
                assert!(
                    built_at > metadata.modified().unwrap(),
                    "{} is stale relative to {}. {rebuild}",
                    artifact.display(),
                    input.display()
                );
            }
        }
        fs::read(&artifact)
            .unwrap_or_else(|err| panic!("Cannot read {}: {err}. {rebuild}", artifact.display()))
    })
}

#[derive(Clone, Copy)]
enum Actor {
    Owner,
    Guardian,
    Stranger,
}

use Actor::{Guardian, Owner, Stranger};

struct VaultTest {
    svm: LiteSVM,
    owner: Keypair,
    guardian: Keypair,
    stranger: Keypair,
    destination: Pubkey,
    recovery: Pubkey,
    vault: Pubkey,
    bump: u8,
}

impl VaultTest {
    fn new() -> Self {
        let owner = Keypair::new();
        let guardian = Keypair::new();
        let stranger = Keypair::new();
        let destination = Pubkey::new_unique();
        let recovery = Pubkey::new_unique();
        let (vault, bump) = Pubkey::find_program_address(
            &[VAULT_SEED, owner.pubkey().as_ref(), &VAULT_ID.to_le_bytes()],
            &fren::ID,
        );
        let mut svm = LiteSVM::new();
        svm.add_program(fren::ID, program_bytes()).unwrap();
        for address in [
            owner.pubkey(),
            guardian.pubkey(),
            stranger.pubkey(),
            destination,
            recovery,
        ] {
            svm.airdrop(&address, 1_000_000_000).unwrap();
        }
        let mut fixture = Self {
            svm,
            owner,
            guardian,
            stranger,
            destination,
            recovery,
            vault,
            bump,
        };
        fixture.set_time(START_TS);
        fixture
    }

    fn initialized() -> Self {
        let mut fixture = Self::new();
        fixture
            .init(fixture.guardian.pubkey(), fixture.recovery, MIN_DELAY_SECS)
            .unwrap();
        fixture
    }

    fn funded() -> Self {
        let mut fixture = Self::initialized();
        fixture
            .submit(
                system_instruction::transfer(&fixture.owner.pubkey(), &fixture.vault, FUNDS),
                Owner,
            )
            .unwrap();
        fixture
    }

    fn set_time(&mut self, unix_timestamp: i64) {
        let mut clock = self.svm.get_sysvar::<Clock>();
        clock.unix_timestamp = unix_timestamp;
        self.svm.set_sysvar(&clock);
    }

    fn state(&self) -> Vault {
        let account = self.svm.get_account(&self.vault).unwrap();
        Vault::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    fn rent_floor(&self) -> u64 {
        let account = self.svm.get_account(&self.vault).unwrap();
        self.svm
            .minimum_balance_for_rent_exemption(account.data.len())
    }

    fn balance(&self, address: Pubkey) -> u64 {
        self.svm.get_balance(&address).unwrap()
    }

    fn address(&self, actor: Actor) -> Pubkey {
        match actor {
            Owner => self.owner.pubkey(),
            Guardian => self.guardian.pubkey(),
            Stranger => self.stranger.pubkey(),
        }
    }

    // The stranger pays fees so the tests can assert exact balance changes for other wallets.
    fn submit(&mut self, instruction: Instruction, actor: Actor) -> TransactionResult {
        self.svm.expire_blockhash();
        let message = Message::new_with_blockhash(
            &[instruction],
            Some(&self.stranger.pubkey()),
            &self.svm.latest_blockhash(),
        );
        let mut signers = vec![&self.stranger];
        match actor {
            Owner => signers.push(&self.owner),
            Guardian => signers.push(&self.guardian),
            Stranger => {}
        }
        let tx =
            VersionedTransaction::try_new(VersionedMessage::Legacy(message), &signers).unwrap();
        self.svm.send_transaction(tx)
    }

    fn init(&mut self, guardian: Pubkey, recovery: Pubkey, delay_secs: i64) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::InitVault {
                    owner: self.owner.pubkey(),
                    vault: self.vault,
                    system_program: system_program::ID,
                },
                instruction::InitVault {
                    vault_id: VAULT_ID,
                    guardian,
                    recovery,
                    delay_secs,
                },
            ),
            Owner,
        )
    }

    fn deposit(&mut self, depositor: Actor, amount: u64) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::Deposit {
                    depositor: self.address(depositor),
                    vault: self.vault,
                    system_program: system_program::ID,
                },
                instruction::Deposit { amount },
            ),
            depositor,
        )
    }

    fn request(&mut self, actor: Actor, amount: u64, destination: Pubkey) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::RequestWithdraw {
                    owner: self.address(actor),
                    vault: self.vault,
                },
                instruction::RequestWithdraw {
                    amount,
                    destination,
                },
            ),
            actor,
        )
    }

    fn queue(&mut self, amount: u64) {
        self.request(Owner, amount, self.destination).unwrap();
    }

    fn authority_ix(&mut self, actor: Actor, data: impl InstructionData) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::VaultAuthority {
                    authority: self.address(actor),
                    vault: self.vault,
                },
                data,
            ),
            actor,
        )
    }

    fn execute(&mut self, destination: Pubkey) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::Execute {
                    vault: self.vault,
                    destination,
                },
                instruction::Execute {},
            ),
            Stranger,
        )
    }

    fn rescue(&mut self, actor: Actor, recovery: Pubkey) -> TransactionResult {
        self.submit(
            build_ix(
                accounts::Rescue {
                    guardian: self.address(actor),
                    vault: self.vault,
                    recovery,
                },
                instruction::Rescue {},
            ),
            actor,
        )
    }
}

fn build_ix(accounts: impl ToAccountMetas, data: impl InstructionData) -> Instruction {
    Instruction::new_with_bytes(fren::ID, &data.data(), accounts.to_account_metas(None))
}

fn assert_error(result: TransactionResult, code: u32) {
    let failure = result.expect_err("expected a custom program error");
    assert_eq!(
        failure.err,
        TransactionError::InstructionError(0, InstructionError::Custom(code)),
        "{:?}",
        failure.meta.logs
    );
}

#[test]
fn happy_path_with_plain_transfer_and_permissionless_execute_at_unlock() {
    let mut f = VaultTest::funded();
    let state = f.state();
    assert_eq!(state.owner, f.owner.pubkey());
    assert_eq!(state.guardian, f.guardian.pubkey());
    assert_eq!(state.recovery, f.recovery);
    assert_eq!(state.vault_id, VAULT_ID);
    assert_eq!(state.delay_secs, MIN_DELAY_SECS);
    assert_eq!(state.bump, f.bump);
    assert_eq!(state.created_ts, START_TS);
    assert_eq!(state.request_nonce, 0);
    assert!(state.pending.is_none());
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);

    let before = f.balance(f.destination);
    f.queue(FUNDS);
    let pending = f.state().pending.unwrap();
    assert_eq!(pending.request_nonce, 1);
    assert_eq!(pending.amount, FUNDS);
    assert_eq!(pending.destination, f.destination);
    assert_eq!(pending.unlock_ts, START_TS + MIN_DELAY_SECS);
    assert!(!pending.approved);
    assert_eq!(f.balance(f.destination), before);
    f.set_time(pending.unlock_ts);

    f.execute(f.destination).unwrap();
    assert_eq!(f.balance(f.destination), before + FUNDS);
    assert_eq!(f.balance(f.vault), f.rent_floor());
    assert!(f.state().pending.is_none());
    assert_error(f.execute(f.destination), 6001);
}

#[test]
fn execute_one_second_early_fails_and_preserves_request() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    f.set_time(START_TS + MIN_DELAY_SECS - 1);
    let before = f.balance(f.destination);
    assert_error(f.execute(f.destination), 6000);
    assert_eq!(f.balance(f.destination), before);
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);
    assert!(f.state().pending.is_some());
}

#[test]
fn permissionless_convenience_deposit() {
    let mut f = VaultTest::initialized();
    let before = f.balance(f.guardian.pubkey());
    f.deposit(Guardian, FUNDS).unwrap();
    assert_eq!(f.balance(f.guardian.pubkey()), before - FUNDS);
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);
}

#[test]
fn non_owner_cannot_request() {
    let mut f = VaultTest::funded();
    assert_error(f.request(Guardian, FUNDS, f.destination), 6003);
    assert!(f.state().pending.is_none());
}

#[test]
fn guardian_can_cancel_and_cancelled_request_cannot_execute() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    f.authority_ix(Guardian, instruction::Cancel {}).unwrap();
    assert!(f.state().pending.is_none());
    f.set_time(START_TS + MIN_DELAY_SECS);
    assert_error(f.execute(f.destination), 6001);
}

#[test]
fn owner_can_cancel_and_request_again() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    let expected_nonce = f.state().pending.unwrap().request_nonce;
    f.authority_ix(Guardian, instruction::Approve { expected_nonce })
        .unwrap();
    f.authority_ix(Owner, instruction::Cancel {}).unwrap();
    assert!(f.state().pending.is_none());
    f.queue(1);
    let pending = f.state().pending.unwrap();
    assert_eq!(pending.amount, 1);
    assert!(!pending.approved);
}

#[test]
fn stale_approval_cannot_unlock_a_replacement_request() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    let expected_nonce = f.state().pending.unwrap().request_nonce;

    f.set_time(START_TS + 1);
    f.authority_ix(Owner, instruction::Cancel {}).unwrap();
    f.queue(FUNDS);

    assert_error(
        f.authority_ix(Guardian, instruction::Approve { expected_nonce }),
        6013,
    );
    let state = f.state();
    let replacement = state.pending.unwrap();
    assert_eq!(replacement.request_nonce, expected_nonce + 1);
    assert_eq!(state.request_nonce, replacement.request_nonce);
    assert!(!replacement.approved);
    assert_eq!(replacement.unlock_ts, START_TS + 1 + MIN_DELAY_SECS);

    let before = f.balance(f.destination);
    f.set_time(replacement.unlock_ts - 1);
    assert_error(f.execute(f.destination), 6000);
    assert_eq!(f.balance(f.destination), before);

    f.set_time(replacement.unlock_ts);
    f.execute(f.destination).unwrap();
    assert_eq!(f.balance(f.destination), before + FUNDS);
    assert_eq!(f.state().request_nonce, replacement.request_nonce);
}

#[test]
fn stranger_cannot_cancel() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    assert_error(f.authority_ix(Stranger, instruction::Cancel {}), 6003);
    assert!(f.state().pending.is_some());
}

#[test]
fn guardian_rescues_full_withdrawable_balance_keeps_vault_open_and_clears_pending() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS / 2);
    let before = f.balance(f.recovery);

    f.rescue(Guardian, f.recovery).unwrap();
    assert_eq!(f.balance(f.recovery), before + FUNDS);
    assert_eq!(f.balance(f.vault), f.rent_floor());
    assert!(f.state().pending.is_none());
    f.rescue(Guardian, f.recovery).unwrap();
    assert_eq!(f.balance(f.recovery), before + FUNDS);
    f.deposit(Guardian, FUNDS).unwrap();
    f.queue(FUNDS);
}

#[test]
fn non_guardian_cannot_rescue() {
    let mut f = VaultTest::funded();
    assert_error(f.rescue(Owner, f.recovery), 6003);
    assert_error(f.rescue(Stranger, f.recovery), 6003);
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);
}

#[test]
fn wrong_recovery_is_rejected() {
    let mut f = VaultTest::funded();
    assert_error(f.rescue(Guardian, f.destination), 6008);
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);
}

#[test]
fn wrong_destination_is_rejected_after_unlock() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    f.set_time(START_TS + MIN_DELAY_SECS);
    assert_error(f.execute(f.recovery), 6007);
    assert!(f.state().pending.is_some());
    assert_eq!(f.balance(f.vault), f.rent_floor() + FUNDS);
}

#[test]
fn second_request_cannot_overwrite_first() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    assert_error(f.request(Owner, 1, f.recovery), 6002);
    let pending = f.state().pending.unwrap();
    assert_eq!(pending.amount, FUNDS);
    assert_eq!(pending.destination, f.destination);
}

#[test]
fn only_guardian_approval_allows_early_execute() {
    let mut f = VaultTest::funded();
    f.queue(FUNDS);
    let before = f.balance(f.destination);
    let expected_nonce = f.state().pending.unwrap().request_nonce;
    assert_error(
        f.authority_ix(Owner, instruction::Approve { expected_nonce }),
        6003,
    );
    assert_error(
        f.authority_ix(Stranger, instruction::Approve { expected_nonce }),
        6003,
    );
    assert_error(f.execute(f.destination), 6000);
    f.authority_ix(Guardian, instruction::Approve { expected_nonce })
        .unwrap();
    let pending = f.state().pending.unwrap();
    assert!(pending.approved);
    assert_eq!(pending.unlock_ts, START_TS + MIN_DELAY_SECS);
    f.execute(f.destination).unwrap();
    assert_eq!(f.balance(f.destination), before + FUNDS);
    assert_eq!(f.balance(f.vault), f.rent_floor());
    assert!(f.state().pending.is_none());
}

#[test]
fn request_cannot_spend_rent_reserve() {
    let mut f = VaultTest::funded();
    assert_error(f.request(Owner, FUNDS + 1, f.destination), 6004);
    assert!(f.state().pending.is_none());
}

#[test]
fn cancel_approve_and_execute_require_pending_request() {
    let mut f = VaultTest::initialized();
    assert_error(f.authority_ix(Owner, instruction::Cancel {}), 6001);
    assert_error(
        f.authority_ix(Guardian, instruction::Approve { expected_nonce: 1 }),
        6001,
    );
    assert_error(f.execute(f.destination), 6001);
}

#[test]
fn delay_bounds_are_enforced_and_guardian_can_be_recovery() {
    let mut f = VaultTest::new();
    let guardian = f.guardian.pubkey();
    assert_error(f.init(guardian, guardian, MIN_DELAY_SECS - 1), 6005);
    assert_error(f.init(guardian, guardian, MAX_DELAY_SECS + 1), 6005);
    f.init(guardian, guardian, MAX_DELAY_SECS).unwrap();
    assert_eq!(f.state().delay_secs, MAX_DELAY_SECS);

    f.deposit(Owner, FUNDS).unwrap();
    let before = f.balance(guardian);
    f.rescue(Guardian, guardian).unwrap();
    assert_eq!(f.balance(guardian), before + FUNDS);
}

#[test]
fn owner_vault_and_default_are_invalid_guardian_addresses() {
    let mut f = VaultTest::new();
    assert_error(f.init(f.owner.pubkey(), f.recovery, MIN_DELAY_SECS), 6006);
    assert_error(f.init(f.vault, f.recovery, MIN_DELAY_SECS), 6006);
    assert_error(f.init(Pubkey::default(), f.recovery, MIN_DELAY_SECS), 6006);
    assert!(f.svm.get_account(&f.vault).is_none());
}

#[test]
fn owner_vault_and_default_are_invalid_recovery_addresses() {
    let mut f = VaultTest::new();
    let guardian = f.guardian.pubkey();
    assert_error(f.init(guardian, f.owner.pubkey(), MIN_DELAY_SECS), 6009);
    assert_error(f.init(guardian, f.vault, MIN_DELAY_SECS), 6009);
    assert_error(f.init(guardian, Pubkey::default(), MIN_DELAY_SECS), 6009);
    assert!(f.svm.get_account(&f.vault).is_none());
}

#[test]
fn zero_amount_and_self_destination_are_rejected() {
    let mut f = VaultTest::funded();
    assert_error(f.deposit(Owner, 0), 6010);
    assert_error(f.request(Owner, 0, f.destination), 6010);
    assert_error(f.request(Owner, FUNDS, f.vault), 6011);
    assert!(f.state().pending.is_none());
}

#[test]
fn timestamp_overflow_is_rejected() {
    let mut f = VaultTest::funded();
    f.set_time(i64::MAX);
    assert_error(f.request(Owner, FUNDS, f.destination), 6012);
    assert!(f.state().pending.is_none());
}

#[test]
fn withdraw_to_unfunded_destination_at_recipient_rent_minimum() {
    let mut f = VaultTest::funded();
    let destination = Pubkey::new_unique();
    let amount = f.svm.minimum_balance_for_rent_exemption(0);
    assert!(f.svm.get_account(&destination).is_none());

    f.request(Owner, amount, destination).unwrap();
    f.set_time(START_TS + MIN_DELAY_SECS);
    f.execute(destination).unwrap();
    assert_eq!(f.balance(destination), amount);
    assert!(f.state().pending.is_none());
}

#[test]
fn small_rescue_can_retry_after_funding_a_fresh_recovery_address() {
    let mut f = VaultTest::new();
    let recovery = Pubkey::new_unique();
    let rent_minimum = f.svm.minimum_balance_for_rent_exemption(0);
    let amount = rent_minimum - 1;
    f.init(f.guardian.pubkey(), recovery, MIN_DELAY_SECS)
        .unwrap();
    f.deposit(Owner, amount).unwrap();
    f.queue(amount);

    let failure = f.rescue(Guardian, recovery).unwrap_err();
    assert!(matches!(
        failure.err,
        TransactionError::InsufficientFundsForRent { .. }
    ));
    assert!(f.state().pending.is_some());
    assert!(f.svm.get_account(&recovery).is_none());
    assert_eq!(f.balance(f.vault), f.rent_floor() + amount);

    f.svm.airdrop(&recovery, rent_minimum).unwrap();
    f.rescue(Guardian, recovery).unwrap();
    assert_eq!(f.balance(recovery), rent_minimum + amount);
    assert_eq!(f.balance(f.vault), f.rent_floor());
    assert!(f.state().pending.is_none());
}

fn event<T: Event>(tx: TransactionMetadata) -> T {
    for log in tx.logs {
        if let Some(payload) = log.strip_prefix("Program data: ") {
            let bytes = STANDARD.decode(payload).unwrap();
            if let Some(mut body) = bytes.strip_prefix(T::DISCRIMINATOR) {
                return T::deserialize(&mut body).unwrap();
            }
        }
    }
    panic!(
        "expected a Fren event with discriminator {:?}",
        T::DISCRIMINATOR
    );
}

#[test]
fn every_instruction_emits_its_event() {
    let mut f = VaultTest::new();
    let created: VaultCreated = event(
        f.init(f.guardian.pubkey(), f.recovery, MIN_DELAY_SECS)
            .unwrap(),
    );
    assert_eq!(created.vault, f.vault);
    assert_eq!(created.owner, f.owner.pubkey());
    assert_eq!(created.guardian, f.guardian.pubkey());
    assert_eq!(created.recovery, f.recovery);
    assert_eq!(created.vault_id, VAULT_ID);
    assert_eq!(created.delay_secs, MIN_DELAY_SECS);
    assert_eq!(created.created_ts, START_TS);

    let deposited: Deposited = event(f.deposit(Owner, FUNDS).unwrap());
    assert_eq!(deposited.vault, f.vault);
    assert_eq!(deposited.depositor, f.owner.pubkey());
    assert_eq!(deposited.amount, FUNDS);

    let amount = FUNDS / 2;
    let requested: WithdrawRequested = event(f.request(Owner, amount, f.destination).unwrap());
    assert_eq!(requested.vault, f.vault);
    assert_eq!(requested.owner, f.owner.pubkey());
    assert_eq!(requested.destination, f.destination);
    assert_eq!(requested.amount, amount);
    assert_eq!(requested.unlock_ts, START_TS + MIN_DELAY_SECS);
    assert_eq!(requested.request_nonce, 1);

    let cancelled: Cancelled = event(f.authority_ix(Guardian, instruction::Cancel {}).unwrap());
    assert_eq!(cancelled.vault, f.vault);
    assert_eq!(cancelled.authority, f.guardian.pubkey());
    assert_eq!(cancelled.destination, f.destination);
    assert_eq!(cancelled.amount, amount);

    f.queue(amount);
    let expected_nonce = f.state().pending.unwrap().request_nonce;
    let approved: Approved = event(
        f.authority_ix(Guardian, instruction::Approve { expected_nonce })
            .unwrap(),
    );
    assert_eq!(approved.vault, f.vault);
    assert_eq!(approved.guardian, f.guardian.pubkey());
    assert_eq!(approved.amount, amount);
    assert_eq!(approved.destination, f.destination);
    assert_eq!(approved.unlock_ts, START_TS + MIN_DELAY_SECS);
    assert_eq!(approved.request_nonce, requested.request_nonce + 1);

    let executed: Executed = event(f.execute(f.destination).unwrap());
    assert_eq!(executed.vault, f.vault);
    assert_eq!(executed.destination, f.destination);
    assert_eq!(executed.amount, amount);

    let rescued: Rescued = event(f.rescue(Guardian, f.recovery).unwrap());
    assert_eq!(rescued.vault, f.vault);
    assert_eq!(rescued.guardian, f.guardian.pubkey());
    assert_eq!(rescued.recovery, f.recovery);
    assert_eq!(rescued.amount, FUNDS - amount);
}
