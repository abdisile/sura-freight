'use client';

import { createContext, useContext } from 'react';

/** Unread notifications for the signed-in customer or driver (kept live by UserShell). */
export const UnreadContext = createContext(0);

export const useUnread = () => useContext(UnreadContext);
