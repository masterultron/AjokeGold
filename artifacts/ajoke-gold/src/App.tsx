import { Switch, Route, Router as WouterRouter, Link } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { StoreProvider } from "@/context/StoreContext";
import { CartProvider } from "@/context/CartContext";
import { Navbar } from "@/components/Navbar";
import { Checkout } from "./pages/Checkout";
import { Success } from "./components/Success";

import Home from "@/pages/Home";
import Collections from "@/pages/Collections";
import Contact from "@/pages/Contact";
import Admin from "@/pages/Admin";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/collections" component={Collections} />
      <Route path="/contact" component={Contact} />
      <Route path="/checkout" component={Checkout} />
      <Route path="/success" component={Success} />
      <Route path="/admin" component={Admin} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <StoreProvider>
        <CartProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <div className="min-h-[100dvh] bg-[#0a0a0a] flex flex-col">
                <Navbar />
                <main className="flex-1">
                  <Router />
                </main>
                <footer className="border-t border-white/10 py-6 px-6 text-center flex flex-col sm:flex-row items-center justify-center gap-4">
                  <p className="text-white/40 text-xs tracking-widest uppercase">
                    &copy; {new Date().getFullYear()} Ajoke Gold International. All rights reserved.
                  </p>
                  <Link
                    href="/admin"
                    className="text-white/25 hover:text-primary text-[10px] tracking-widest uppercase transition-colors"
                  >
                    Admin
                  </Link>
                </footer>
              </div>
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </CartProvider>
      </StoreProvider>
    </QueryClientProvider>
  );
}

export default App;
