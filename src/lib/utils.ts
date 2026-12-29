import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Issue } from '../types';

export const cn = (...values: ClassValue[]) => twMerge(clsx(values));

export const statusLabel = (status: string) =>
  status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (character) => character.toUpperCase());

export const dateLabel = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const errorMessage = (error: unknown, fallback = 'Something went wrong. Please try again.') =>
  error instanceof Error ? error.message : fallback;

export const issuePath = (issue: Pick<Issue, 'issue_code'>) =>
  `/issues/${encodeURIComponent(issue.issue_code)}`;
