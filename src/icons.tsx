import {
  Apple, Baby, Banknote, Beer, Bike, Bitcoin, Book, Briefcase, Bus, Car, CarTaxiFront, Coffee, CreditCard,
  Droplets, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, HeartPulse, Home, Landmark, Laptop,
  Music, PawPrint, Pill, PiggyBank, Pizza, Plane, Popcorn, Receipt, Scissors, Shapes, Shirt, ShoppingBag,
  ShoppingCart, Smartphone, Sparkles, Tag, Ticket, TrendingUp, Undo2, Users, Utensils, Wallet, Wifi, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  Utensils, ShoppingCart, Coffee, Pizza, Beer, Apple, Bus, CarTaxiFront, Car, Fuel, Plane, Bike, Home, Receipt,
  Smartphone, Wifi, Zap, Droplets, Shirt, HeartPulse, Pill, Dumbbell, Popcorn, Gamepad2, Music, Ticket, Gift,
  Users, Baby, PawPrint, ShoppingBag, PiggyBank, Bitcoin, HandCoins, Shapes, Banknote, Wallet, TrendingUp, Undo2,
  Briefcase, GraduationCap, Laptop, Wrench, Scissors, Sparkles, Landmark, CreditCard, Book, Tag,
};
export const ICON_NAMES = Object.keys(ICONS);

export function CatIcon({ name, size = 20 }: { name: string; size?: number }) {
  const I = ICONS[name] ?? Tag;
  return <I size={size} strokeWidth={2} />;
}

export function CatBadge({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: color + '26', color }}>
      <CatIcon name={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}
