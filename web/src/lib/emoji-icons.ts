import {
  AlarmClock, Bot, Camera, Crown, FileText, Gem, Laptop, Lock, Mic, NotebookPen, PartyPopper, ScrollText,
  Rocket, Scissors, Shield, Smartphone, Smile, Sparkles, Star, Shrink, Hand, type LucideIcon,
} from "lucide-react";
import type { EmojiName } from "./emoji";

/**
 * Design v3 is flat: every former 3D emoji key renders as one line icon (lucide, stroke 1.5).
 * The keys stay the same so dashboard promos and the apps keep working.
 */
export const EMOJI_ICONS: Record<EmojiName, LucideIcon> = {
  page: FileText,
  phone: Smartphone,
  scissors: Scissors,
  clamp: Shrink,
  mic: Mic,
  camera: Camera,
  sparkles: Sparkles,
  wave: Hand,
  party: PartyPopper,
  lock: Lock,
  gem: Gem,
  rocket: Rocket,
  robot: Bot,
  cool: Smile,
  starstruck: Star,
  shield: Shield,
  laptop: Laptop,
  sweat: Smile,
  crown: Crown,
  memo: ScrollText,
  notepad: NotebookPen,
  alarm: AlarmClock,
};
