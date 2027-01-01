import { Link } from "react-router-dom";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/">
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#64748B] md:flex">
          <a href="/#how-it-works" className="hover:text-[#0B1220]">
            How It Works
          </a>
          <a href="/#features" className="hover:text-[#0B1220]">
            Features
          </a>
          <a href="/#security" className="hover:text-[#0B1220]">
            Security
          </a>
          <Link to="/verify" className="hover:text-[#0B1220]">
            Track Shipment
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link to="/verify">Verify QR</Link>
          </Button>
          <Button variant="default" size="sm" asChild>
            <Link to="/login">Login</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
