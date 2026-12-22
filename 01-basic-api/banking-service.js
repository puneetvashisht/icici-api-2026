'use strict';

const crypto = require('node:crypto');

/**
 * Pure domain store and business logic for the Basic Banking REST API.
 * Separated from HTTP transport so it can be unit-tested cleanly without sockets.
 */
class BankingService {
  constructor(initialAccounts = []) {
    this.accounts = new Map();
    this.transfers = [];
    this.idempotencyCache = new Map();

    const seed = initialAccounts.length > 0 ? initialAccounts : [
      { id: 'ACC-1001', holderName: 'Aarav Sharma', accountType: 'SAVINGS', balance: 50000, currency: 'INR' },
      { id: 'ACC-1002', holderName: 'Priya Nair', accountType: 'CURRENT', balance: 120000, currency: 'INR' },
      { id: 'ACC-1003', holderName: 'Vikram Mehta', accountType: 'SAVINGS', balance: 1500, currency: 'INR' }
    ];

    for (const acc of seed) {
      this.accounts.set(acc.id, { ...acc, createdAt: acc.createdAt || new Date().toISOString() });
    }
  }

  listAccounts() {
    return Array.from(this.accounts.values());
  }

  getAccount(id) {
    return this.accounts.get(id) || null;
  }

  createAccount({ holderName, accountType = 'SAVINGS', initialDeposit = 0, currency = 'INR' }) {
    if (typeof holderName !== 'string' || holderName.trim().length < 2 || holderName.trim().length > 80) {
      throw createDomainError(400, 'VALIDATION_ERROR', 'holderName must be between 2 and 80 characters.');
    }
    const allowedTypes = ['SAVINGS', 'CURRENT'];
    if (!allowedTypes.includes(accountType)) {
      throw createDomainError(400, 'VALIDATION_ERROR', `accountType must be one of: ${allowedTypes.join(', ')}.`);
    }
    if (typeof initialDeposit !== 'number' || !Number.isFinite(initialDeposit) || initialDeposit < 0) {
      throw createDomainError(400, 'VALIDATION_ERROR', 'initialDeposit must be a non-negative number.');
    }
    if (currency !== 'INR') {
      throw createDomainError(400, 'VALIDATION_ERROR', 'Only INR currency is supported in this sandbox.');
    }

    const nextNum = 1001 + this.accounts.size;
    const account = {
      id: `ACC-${nextNum}`,
      holderName: holderName.trim(),
      accountType,
      balance: Number(initialDeposit.toFixed(2)),
      currency,
      createdAt: new Date().toISOString()
    };
    this.accounts.set(account.id, account);
    return account;
  }

  transferFunds({ fromAccountId, toAccountId, amount, currency = 'INR', remarks = '' }, idempotencyKey = null) {
    if (idempotencyKey && this.idempotencyCache.has(idempotencyKey)) {
      return { ...this.idempotencyCache.get(idempotencyKey), idempotentReplay: true };
    }

    if (!fromAccountId || !toAccountId) {
      throw createDomainError(400, 'VALIDATION_ERROR', 'fromAccountId and toAccountId are required.');
    }
    if (fromAccountId === toAccountId) {
      throw createDomainError(422, 'SAME_ACCOUNT', 'Source and destination accounts cannot be the same.');
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw createDomainError(400, 'VALIDATION_ERROR', 'amount must be a positive number up to 1,000,000.');
    }
    if (currency !== 'INR') {
      throw createDomainError(400, 'VALIDATION_ERROR', 'Only INR transfers are supported.');
    }

    const source = this.accounts.get(fromAccountId);
    const destination = this.accounts.get(toAccountId);
    if (!source) {
      throw createDomainError(404, 'ACCOUNT_NOT_FOUND', `Source account ${fromAccountId} not found.`);
    }
    if (!destination) {
      throw createDomainError(404, 'ACCOUNT_NOT_FOUND', `Destination account ${toAccountId} not found.`);
    }
    if (source.balance < amount) {
      throw createDomainError(422, 'INSUFFICIENT_FUNDS', `Insufficient balance in ${fromAccountId}. Available: ${source.balance} INR.`);
    }

    const roundedAmount = Number(amount.toFixed(2));
    source.balance = Number((source.balance - roundedAmount).toFixed(2));
    destination.balance = Number((destination.balance + roundedAmount).toFixed(2));

    const transfer = {
      transactionId: `TXN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      fromAccountId,
      toAccountId,
      amount: roundedAmount,
      currency,
      remarks: typeof remarks === 'string' ? remarks.slice(0, 140) : '',
      status: 'COMPLETED',
      timestamp: new Date().toISOString(),
      sourceRemainingBalance: source.balance
    };

    this.transfers.unshift(transfer);
    if (idempotencyKey) {
      this.idempotencyCache.set(idempotencyKey, transfer);
    }
    return { ...transfer, idempotentReplay: false };
  }

  listTransfers() {
    return this.transfers;
  }
}

function createDomainError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

module.exports = { BankingService, createDomainError };
