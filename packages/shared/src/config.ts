// Client-side constants only. Business policies live in the database (`app_settings`),
// not here, so the server stays the source of truth (DECISIONS.md).

/** PLACEHOLDER(D-02): working name only; final brand not chosen. */
export const BRAND_NAME = 'Freight Ethiopia';

export const ROLES = ['customer', 'driver', 'admin'] as const;
export type Role = (typeof ROLES)[number];
