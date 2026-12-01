import React from 'react';
import {
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Plane,
  Repeat,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';

export const CATEGORY_ICON_OPTIONS = [
  {key: 'utensils', label: 'Food'},
  {key: 'coffee', label: 'Cafe'},
  {key: 'shopping-bag', label: 'Groceries'},
  {key: 'car', label: 'Transport'},
  {key: 'zap', label: 'Utilities'},
  {key: 'home', label: 'Housing'},
  {key: 'tag', label: 'Shopping'},
  {key: 'heart-pulse', label: 'Health'},
  {key: 'trending-up', label: 'Invest'},
  {key: 'repeat', label: 'Subs'},
  {key: 'wifi', label: 'Internet'},
  {key: 'film', label: 'Media'},
  {key: 'plane', label: 'Travel'},
  {key: 'briefcase', label: 'Work'},
  {key: 'book', label: 'Education'},
  {key: 'dumbbell', label: 'Fitness'},
  {key: 'gift', label: 'Gifts'},
  {key: 'gamepad', label: 'Gaming'},
] as const;

export const PAYMENT_ICON_OPTIONS = [
  {key: 'smartphone', label: 'UPI / Mobile'},
  {key: 'banknote', label: 'Cash'},
  {key: 'credit-card', label: 'Credit Card'},
  {key: 'card', label: 'Debit Card'},
  {key: 'landmark', label: 'Bank Transfer'},
  {key: 'wallet', label: 'Wallet'},
] as const;

export const DynamicIcon: React.FC<{
  name: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({name, className = 'w-4 h-4', style}) => {
  switch (name) {
    case 'utensils':
      return <Utensils className={className} style={style} />;
    case 'coffee':
      return <Coffee className={className} style={style} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} style={style} />;
    case 'car':
      return <Car className={className} style={style} />;
    case 'zap':
      return <Zap className={className} style={style} />;
    case 'home':
      return <Home className={className} style={style} />;
    case 'heart-pulse':
      return <HeartPulse className={className} style={style} />;
    case 'trending-up':
      return <TrendingUp className={className} style={style} />;
    case 'repeat':
      return <Repeat className={className} style={style} />;
    case 'wifi':
      return <Wifi className={className} style={style} />;
    case 'film':
      return <Film className={className} style={style} />;
    case 'plane':
      return <Plane className={className} style={style} />;
    case 'briefcase':
      return <Briefcase className={className} style={style} />;
    case 'book':
      return <BookOpen className={className} style={style} />;
    case 'dumbbell':
      return <Dumbbell className={className} style={style} />;
    case 'gift':
      return <Gift className={className} style={style} />;
    case 'gamepad':
      return <Gamepad2 className={className} style={style} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
    case 'smartphone':
      return <Smartphone className={className} style={style} />;
    case 'banknote':
      return <Banknote className={className} style={style} />;
    case 'credit-card':
    case 'card':
      return <CreditCard className={className} style={style} />;
    case 'landmark':
      return <Landmark className={className} style={style} />;
    case 'wallet':
      return <Wallet className={className} style={style} />;
    case 'tag':
    default:
      return <Tag className={className} style={style} />;
  }
};
