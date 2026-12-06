// src/lib/auth.ts
import { page } from '$app/stores';
import { get } from 'svelte/store';

export async function getSession() {
  // This will call the load function on the server
  const response = await fetch('/auth/session');
  if (!response.ok) return null;
  return await response.json();
}