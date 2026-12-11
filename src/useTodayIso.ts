import { useSyncExternalStore } from 'react';
import { toISODate } from './dateUtils';

const listeners = new Set<() => void>();
let currentDay = toISODate(new Date());
let midnightTimer: ReturnType<typeof setTimeout> | null = null;
let intervalTimer: ReturnType<typeof setInterval> | null = null;

/** Milliseconds until the next local midnight (+100ms buffer to ensure the new day). */
export function msUntilNextMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 100);
  return Math.max(250, nextMidnight.getTime() - now.getTime());
}

function notifyIfDayChanged(): void {
  const next = toISODate(new Date());
  if (next !== currentDay) {
    currentDay = next;
    for (const listener of listeners) {
      listener();
    }
  }
}

function scheduleMidnightTimer(): void {
  if (midnightTimer !== null) {
    clearTimeout(midnightTimer);
  }
  midnightTimer = setTimeout(() => {
    notifyIfDayChanged();
    if (listeners.size > 0) {
      scheduleMidnightTimer();
    }
  }, msUntilNextMidnight());
}

function onWakeOrFocus(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  notifyIfDayChanged();
  if (listeners.size > 0) {
    scheduleMidnightTimer();
  }
}

function startTracking(): void {
  currentDay = toISODate(new Date());
  scheduleMidnightTimer();
  // Fallback poll every minute in case sleep/wake or clock changes skip a timer/event.
  intervalTimer = setInterval(notifyIfDayChanged, 60_000);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onWakeOrFocus);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onWakeOrFocus);
  }
}

function stopTracking(): void {
  if (midnightTimer !== null) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
  if (intervalTimer !== null) {
    clearInterval(intervalTimer);
    intervalTimer = null;
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onWakeOrFocus);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('focus', onWakeOrFocus);
  }
}

export function subscribeTodayIso(listener: () => void): () => void {
  if (listeners.size === 0) {
    startTracking();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopTracking();
    }
  };
}

export function getTodayIsoSnapshot(): string {
  if (listeners.size === 0) {
    return toISODate(new Date());
  }
  return currentDay;
}

/**
 * Subscribe to the current local calendar date ('YYYY-MM-DD').
 * Re-renders consumers automatically at local midnight or when the tab wakes/focuses on a new day.
 */
export function useTodayIso(): string {
  return useSyncExternalStore(subscribeTodayIso, getTodayIsoSnapshot);
}
