import { env } from '@/config/env';
import { apiClient } from '@/shared/api/client';
import { endpoints } from '@/shared/api/endpoints';
import {
  mockWalletService,
  type WalletTopUpMethod,
  type WalletTransaction,
  type WithdrawRequest,
} from '@/shared/api/mock/wallets.mock';
import { getAuthToken } from '@/shared/stores';
import type { ApiResponse } from '@/shared/types/models';

function usesRealSession(): boolean {
  const token = getAuthToken();
  return !env.useMockApi || Boolean(token && !token.startsWith('mock-'));
}

export const walletsService = {
  async getBalance(userId: string): Promise<number> {
    if (!usesRealSession()) return mockWalletService.getBalance(userId);
    const response = await apiClient.get<ApiResponse<{ balance: number }>>(endpoints.wallets.myBalance);
    return response.data.data.balance;
  },

  async getClinicBalance(clinicId: string): Promise<number> {
    if (!usesRealSession()) return mockWalletService.getClinicBalance(clinicId);
    const response = await apiClient.get<ApiResponse<{ balance: number }>>(endpoints.wallets.clinicBalance, {
      params: { clinicId },
    });
    return response.data.data.balance;
  },

  async requestTopUp(input: {
    kind?: 'patient' | 'clinic';
    clinicId?: string;
    userId: string;
    name: string;
    amount: number;
    method: WalletTopUpMethod;
    senderNumber: string;
    receiptUri?: string;
  }) {
    if (!usesRealSession()) return mockWalletService.requestTopUp(input);
    const response = await apiClient.post<ApiResponse<unknown>>(endpoints.wallets.topups, {
      kind: input.kind ?? 'patient',
      clinicId: input.clinicId,
      name: input.name,
      amount: input.amount,
      method: input.method,
      senderNumber: input.senderNumber,
      receiptUrl: input.receiptUri,
    });
    return response.data.data;
  },

  async listClinicTopUpRequests(clinicId: string) {
    if (!usesRealSession()) return mockWalletService.listClinicTopUpRequests(clinicId);
    const response = await apiClient.get<ApiResponse<unknown[]>>(endpoints.wallets.clinicTopups, {
      params: { clinicId },
    });
    return response.data.data;
  },

  async listClinicTransactions(clinicId: string): Promise<WalletTransaction[]> {
    if (!usesRealSession()) return mockWalletService.listClinicTransactions(clinicId);
    const response = await apiClient.get<ApiResponse<WalletTransaction[]>>(endpoints.wallets.clinicTransactions, {
      params: { clinicId },
    });
    return response.data.data;
  },

  async listWithdrawals(input: {
    kind: 'patient' | 'clinic';
    clinicId?: string;
    userId?: string;
  }): Promise<WithdrawRequest[]> {
    return mockWalletService.listWithdrawals(input);
  },

  async requestWithdraw(input: {
    kind: 'patient' | 'clinic';
    clinicId?: string;
    userId: string;
    amount: number;
    method: WalletTopUpMethod;
    destinationNumber: string;
  }) {
    return mockWalletService.requestWithdraw(input);
  },
};