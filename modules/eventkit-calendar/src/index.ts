import { requireOptionalNativeModule } from 'expo-modules-core';

export type CalendarAuthorization = 'notDetermined' | 'denied' | 'restricted' | 'writeOnly' | 'fullAccess' | 'authorized' | 'unknown';
export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  calendar: string;
  location?: string;
  notes?: string;
};

type NativeEventKitCalendar = {
  requestAccess(): Promise<CalendarAuthorization>;
  authorizationStatus(): Promise<CalendarAuthorization>;
  getEvents(start: string, end: string): Promise<CalendarEvent[]>;
  createEvent(title: string, start: string, end: string, notes: string, location: string): Promise<string>;
  removeEvent(id: string): Promise<void>;
};

const nativeModule = requireOptionalNativeModule<NativeEventKitCalendar>('EventKitCalendar');

export const isEventKitAvailable = () => Boolean(nativeModule);
export const requestCalendarAccess = () => nativeModule?.requestAccess() ?? Promise.resolve('unknown' as const);
export const getCalendarAuthorization = () => nativeModule?.authorizationStatus() ?? Promise.resolve('unknown' as const);
export const getCalendarEvents = (start: Date, end: Date) => nativeModule?.getEvents(start.toISOString(), end.toISOString()) ?? Promise.resolve([]);
export const createCalendarEvent = (title: string, start: Date, end: Date, notes = '', location = '') => nativeModule?.createEvent(title, start.toISOString(), end.toISOString(), notes, location) ?? Promise.reject(new Error('EventKit is unavailable'));
export const removeCalendarEvent = (id: string) => nativeModule?.removeEvent(id) ?? Promise.reject(new Error('EventKit is unavailable'));
