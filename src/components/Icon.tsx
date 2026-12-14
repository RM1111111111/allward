/**
 * Single icon entry point. All icons are thin-stroke Lucide outlines with a
 * consistent stroke width so the whole app reads as one family.
 */
import React from 'react';
import {
  Apple, ArrowDown, ArrowUp, Bell, BookOpen, Briefcase, Calendar, CalendarDays, ChartColumn, Check,
  ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck, Clock, Download, Dumbbell, Ellipsis, Eye,
  EyeOff, Flag, Flame, HeartPulse, Hourglass, House, Info, LayoutGrid, Layers, ListTodo, Lock, LogOut,
  Maximize2, Minimize2, Minus, Monitor, Moon, Palette, PenLine, Pencil, Plus, Repeat, RotateCcw, Search,
  Settings, Shield, SlidersHorizontal, Sparkles, Sun, Target, Timer, Trash2, TriangleAlert, Trophy, User,
  Users, Wallet, X,
} from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';

const ICONS = {
  apple: Apple, arrowDown: ArrowDown, arrowUp: ArrowUp, bell: Bell, book: BookOpen, briefcase: Briefcase,
  calendar: Calendar, calendarDays: CalendarDays, chart: ChartColumn, check: Check, chevronDown: ChevronDown,
  chevronLeft: ChevronLeft, chevronRight: ChevronRight, circle: Circle, circleCheck: CircleCheck, clock: Clock,
  download: Download, dumbbell: Dumbbell, more: Ellipsis, eye: Eye, eyeOff: EyeOff, flag: Flag, flame: Flame,
  heart: HeartPulse, hourglass: Hourglass, home: House, info: Info, grid: LayoutGrid, layers: Layers,
  tasks: ListTodo, lock: Lock, logout: LogOut, expand: Maximize2, shrink: Minimize2, minus: Minus,
  monitor: Monitor, moon: Moon, palette: Palette, pen: PenLine, edit: Pencil, plus: Plus, repeat: Repeat,
  reset: RotateCcw, search: Search, settings: Settings, shield: Shield, sliders: SlidersHorizontal,
  sparkles: Sparkles, sun: Sun, target: Target, timer: Timer, trash: Trash2, warning: TriangleAlert,
  trophy: Trophy, user: User, users: Users, wallet: Wallet, close: X,
} as const;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 22, color, strokeWidth = 1.6 }: IconProps) {
  const { colors } = useTheme();
  const Cmp = ICONS[name];
  return <Cmp size={size} color={color ?? colors.text} strokeWidth={strokeWidth} />;
}
