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
  Users, Wallet, X, Droplet, Utensils, Bed, Zap, Activity, GraduationCap, Play, Pause, Square, SkipForward,
  PiggyBank, Receipt, TrendingUp, TrendingDown, Award, ListChecks, Copy, Star, ArrowRight, Hash, Bandage,
  Brain, Gauge, Medal, Banknote, CreditCard, History, Coffee, BookCopy, Sunrise, NotebookPen, Camera, Image as ImageIcon, Columns2,
  Cloud, CloudUpload, CloudDownload, Mail, Rotate3d, MessageCircle, Share2, Ban, UserPlus, VolumeX, Crown, Send,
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
  droplet: Droplet, utensils: Utensils, bed: Bed, zap: Zap, activity: Activity, graduation: GraduationCap,
  play: Play, pause: Pause, stop: Square, skip: SkipForward, piggy: PiggyBank, receipt: Receipt,
  trendUp: TrendingUp, trendDown: TrendingDown, award: Award, checklist: ListChecks, copy: Copy, star: Star,
  arrowRight: ArrowRight, hash: Hash, bandage: Bandage, brain: Brain, gauge: Gauge, medal: Medal,
  banknote: Banknote, card: CreditCard, history: History, coffee: Coffee, cards: BookCopy, sunrise: Sunrise,
  notebook: NotebookPen, camera: Camera, image: ImageIcon, compare: Columns2,
  cloud: Cloud, cloudUpload: CloudUpload, cloudDownload: CloudDownload, mail: Mail, rotate3d: Rotate3d,
  chat: MessageCircle, share: Share2, block: Ban, userPlus: UserPlus, mute: VolumeX, crown: Crown, send: Send,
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
