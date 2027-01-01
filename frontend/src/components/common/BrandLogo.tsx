import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({
  variant = "dark",
  size = "md",
  className,
}: BrandLogoProps) {
  const iconBox =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-10 w-10" : "h-9 w-9";
  const textSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "flex items-center justify-center rounded-lg bg-[#14B8A6] text-[#0B1220] shadow-sm",
          iconBox
        )}
      >
        <ShieldCheck className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} strokeWidth={2.5} />
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            "font-bold tracking-tight",
            textSize,
            variant === "light" ? "text-white" : "text-[#0B1220]"
          )}
        >
          Seal<span className="text-[#14B8A6]">Trace</span>
        </span>
      </div>
    </div>
  );
}
