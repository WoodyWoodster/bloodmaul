// Links that lead straight into a lobby, and the way back into one after a reload.
import { isCode } from './net.js';

export const linkTo = id => location.origin + '/?g=' + id;
// The game this page was opened for, if any.
export const asked = () => { const id = new URLSearchParams(location.search).get('g'); return isCode(id, 8) ? id : null; };
const tidy = () => { const u = new URL(location.href); if (u.searchParams.has('g')) { u.searchParams.delete('g'); history.replaceState(null, '', u); } };

export const share = async (url, toast) => {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ title: 'Bloodmaul', url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
};

// The address has done its work by the time this is called, so it goes back to normal.
const KEY = 'bloodmaul.lobby';
export const stay = id => { tidy(); try { id ? sessionStorage.setItem(KEY, id) : sessionStorage.removeItem(KEY); } catch {} };
export const stayed = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
