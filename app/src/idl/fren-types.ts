/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/fren.json`.
 */
export type Fren = {
  "address": "BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s",
  "metadata": {
    "name": "fren",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Time-delayed SOL vault"
  },
  "instructions": [
    {
      "name": "approve",
      "docs": [
        "Lets the guardian release the pending withdrawal identified by `expected_nonce`."
      ],
      "discriminator": [
        69,
        74,
        217,
        36,
        115,
        117,
        97,
        76
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "expectedNonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "cancel",
      "docs": [
        "Clears the pending request when signed by the owner or guardian."
      ],
      "discriminator": [
        232,
        219,
        223,
        41,
        219,
        236,
        220,
        190
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "deposit",
      "docs": [
        "Deposits SOL from a signer. Plain System Program transfers also work."
      ],
      "discriminator": [
        242,
        35,
        198,
        137,
        82,
        225,
        242,
        182
      ],
      "accounts": [
        {
          "name": "depositor",
          "writable": true,
          "signer": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "execute",
      "docs": [
        "Sends a matured or guardian-approved withdrawal to its recorded destination."
      ],
      "discriminator": [
        130,
        221,
        242,
        154,
        13,
        193,
        189,
        29
      ],
      "accounts": [
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        },
        {
          "name": "destination",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "initVault",
      "docs": [
        "Opens a SOL vault with an immutable guardian, recovery address, and delay."
      ],
      "discriminator": [
        77,
        79,
        85,
        150,
        33,
        217,
        52,
        106
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "arg",
                "path": "vaultId"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "vaultId",
          "type": "u64"
        },
        {
          "name": "guardian",
          "type": "pubkey"
        },
        {
          "name": "recovery",
          "type": "pubkey"
        },
        {
          "name": "delaySecs",
          "type": "i64"
        }
      ]
    },
    {
      "name": "requestWithdraw",
      "docs": [
        "Queues the owner's withdrawal for execution after the vault delay."
      ],
      "discriminator": [
        137,
        95,
        187,
        96,
        250,
        138,
        31,
        182
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "destination",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "rescue",
      "docs": [
        "Sends all withdrawable SOL to the recovery address and leaves the vault open."
      ],
      "discriminator": [
        42,
        111,
        16,
        88,
        147,
        101,
        209,
        62
      ],
      "accounts": [
        {
          "name": "guardian",
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "vault.owner",
                "account": "vault"
              },
              {
                "kind": "account",
                "path": "vault.vaultId",
                "account": "vault"
              }
            ]
          }
        },
        {
          "name": "recovery",
          "writable": true,
          "relations": [
            "vault"
          ]
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "vault",
      "discriminator": [
        211,
        8,
        232,
        43,
        2,
        152,
        117,
        119
      ]
    }
  ],
  "events": [
    {
      "name": "approved",
      "discriminator": [
        17,
        224,
        150,
        137,
        174,
        104,
        7,
        91
      ]
    },
    {
      "name": "cancelled",
      "discriminator": [
        136,
        23,
        42,
        65,
        143,
        233,
        234,
        46
      ]
    },
    {
      "name": "deposited",
      "discriminator": [
        111,
        141,
        26,
        45,
        161,
        35,
        100,
        57
      ]
    },
    {
      "name": "executed",
      "discriminator": [
        8,
        232,
        139,
        132,
        197,
        45,
        29,
        164
      ]
    },
    {
      "name": "rescued",
      "discriminator": [
        121,
        161,
        19,
        44,
        228,
        240,
        254,
        193
      ]
    },
    {
      "name": "vaultCreated",
      "discriminator": [
        117,
        25,
        120,
        254,
        75,
        236,
        78,
        115
      ]
    },
    {
      "name": "withdrawRequested",
      "discriminator": [
        114,
        16,
        240,
        206,
        93,
        128,
        151,
        39
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notYetUnlocked",
      "msg": "The withdrawal delay has not elapsed."
    },
    {
      "code": 6001,
      "name": "noPendingRequest",
      "msg": "The vault has no pending withdrawal."
    },
    {
      "code": 6002,
      "name": "pendingExists",
      "msg": "The vault already has a pending withdrawal."
    },
    {
      "code": 6003,
      "name": "unauthorized",
      "msg": "The signer is not authorized for this action."
    },
    {
      "code": 6004,
      "name": "insufficientFunds",
      "msg": "The vault has insufficient withdrawable lamports."
    },
    {
      "code": 6005,
      "name": "invalidDelay",
      "msg": "The delay must be between 10 seconds and 30 days."
    },
    {
      "code": 6006,
      "name": "invalidGuardian",
      "msg": "The guardian must differ from the owner, the vault, and the default address."
    },
    {
      "code": 6007,
      "name": "destinationMismatch",
      "msg": "The destination does not match the pending withdrawal."
    },
    {
      "code": 6008,
      "name": "recoveryMismatch",
      "msg": "The recovery account does not match the vault's recovery address."
    },
    {
      "code": 6009,
      "name": "invalidRecovery",
      "msg": "The recovery address must differ from the owner, the vault, and the default address."
    },
    {
      "code": 6010,
      "name": "invalidAmount",
      "msg": "The amount must be greater than zero."
    },
    {
      "code": 6011,
      "name": "invalidDestination",
      "msg": "The withdrawal destination must differ from the vault."
    },
    {
      "code": 6012,
      "name": "arithmeticOverflow",
      "msg": "The lamport, timestamp, or request nonce calculation overflowed."
    },
    {
      "code": 6013,
      "name": "staleApproval",
      "msg": "The approval nonce does not match the pending withdrawal."
    }
  ],
  "types": [
    {
      "name": "approved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "unlockTs",
            "type": "i64"
          },
          {
            "name": "requestNonce",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "cancelled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "destination",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "deposited",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "depositor",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "executed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "pending",
      "docs": [
        "The single outstanding withdrawal, including any guardian approval."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "unlockTs",
            "type": "i64"
          },
          {
            "name": "approved",
            "type": "bool"
          },
          {
            "name": "requestNonce",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "rescued",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "recovery",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "vault",
      "docs": [
        "A vault holds SOL in its own lamports above the rent-exempt minimum."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "recovery",
            "type": "pubkey"
          },
          {
            "name": "delaySecs",
            "type": "i64"
          },
          {
            "name": "vaultId",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "pending",
            "type": {
              "option": {
                "defined": {
                  "name": "pending"
                }
              }
            }
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "requestNonce",
            "docs": [
              "Last issued withdrawal nonce. Zero means no request has been created yet."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "vaultCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "recovery",
            "type": "pubkey"
          },
          {
            "name": "delaySecs",
            "type": "i64"
          },
          {
            "name": "vaultId",
            "type": "u64"
          },
          {
            "name": "createdTs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "withdrawRequested",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "unlockTs",
            "type": "i64"
          },
          {
            "name": "requestNonce",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
