import type { DateKey } from '@/utilities/dates';

export type TxKind = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  kind: TxKind;
  color: string;
  builtIn: boolean;
}

/** Amounts are stored as whole cents (always positive); `kind` gives the direction. */
export interface Transaction {
  id: string;
  createdAt: string;
  date: DateKey;
  kind: TxKind;
  amountCents: number;
  categoryId: string | null;
  note?: string;
  recurringId?: string | null;
}

/** Monthly budget. categoryId null = all spending. */
export interface Budget {
  id: string;
  createdAt: string;
  categoryId: string | null;
  amountCents: number;
}

export interface Contribution {
  id: string;
  date: DateKey;
  /** Negative for a withdrawal. */
  amountCents: number;
  note?: string;
}

export interface SavingsGoal {
  id: string;
  createdAt: string;
  name: string;
  color: string;
  targetCents: number;
  deadline: DateKey | null;
  contributions: Contribution[];
  archived: boolean;
}

export type Frequency = 'weekly' | 'fortnightly' | 'monthly' | 'quarterly' | 'yearly';

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'fortnightly', label: 'Fortnightly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

export interface Recurring {
  id: string;
  createdAt: string;
  name: string;
  kind: TxKind;
  amountCents: number;
  categoryId: string | null;
  frequency: Frequency;
  /** Next date a payment is due. */
  nextDate: DateKey;
  subscription: boolean;
  active: boolean;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-groceries', name: 'Groceries', kind: 'expense', color: '#34D399', builtIn: true },
  { id: 'cat-eating-out', name: 'Eating out', kind: 'expense', color: '#FB923C', builtIn: true },
  { id: 'cat-transport', name: 'Transport', kind: 'expense', color: '#60A5FA', builtIn: true },
  { id: 'cat-bills', name: 'Rent & bills', kind: 'expense', color: '#F87171', builtIn: true },
  { id: 'cat-shopping', name: 'Shopping', kind: 'expense', color: '#F472B6', builtIn: true },
  { id: 'cat-fun', name: 'Entertainment', kind: 'expense', color: '#A78BFA', builtIn: true },
  { id: 'cat-health', name: 'Health & fitness', kind: 'expense', color: '#22D3EE', builtIn: true },
  { id: 'cat-education', name: 'Education', kind: 'expense', color: '#818CF8', builtIn: true },
  { id: 'cat-subscriptions', name: 'Subscriptions', kind: 'expense', color: '#FACC15', builtIn: true },
  { id: 'cat-gifts', name: 'Gifts & giving', kind: 'expense', color: '#FDA4AF', builtIn: true },
  { id: 'cat-other', name: 'Other', kind: 'expense', color: '#94A3B8', builtIn: true },
  { id: 'cat-pay', name: 'Pay', kind: 'income', color: '#39F58B', builtIn: true },
  { id: 'cat-allowance', name: 'Allowance', kind: 'income', color: '#A3E635', builtIn: true },
  { id: 'cat-side', name: 'Side hustle', kind: 'income', color: '#2DD4BF', builtIn: true },
  { id: 'cat-gift-in', name: 'Gifts received', kind: 'income', color: '#FDE68A', builtIn: true },
  { id: 'cat-other-in', name: 'Other income', kind: 'income', color: '#CBD5E1', builtIn: true },
];
