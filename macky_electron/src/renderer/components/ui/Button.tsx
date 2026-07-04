import { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  className?: string;
}

const variants = {
  primary: 'bg-accent text-[#0D0D0D] hover:bg-[#00dd77] focus:ring-accent/50',
  secondary: 'bg-[#1A1A1A] border border-[#2A2A2A] hover:border-gray-500 focus:ring-gray-500/50',
  danger: 'bg-danger/20 text-danger border border-danger/50 hover:bg-danger/30 focus:ring-danger/50',
  ghost: 'bg-transparent hover:bg-white/10 focus:ring-white/30',
};

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`
        rounded-lg font-medium transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#0D0D0D]
        disabled:opacity-50 disabled:cursor-not-allowed
        ${variants[variant]} ${sizes[size]} ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
