import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import AuthPage from "./pages/Auth";
import NovaSenha from "./pages/NovaSenha";
import OAuthConsent from "./pages/OAuthConsent";

// Se /nova-senha não estiver nas Redirect URLs, o Supabase manda o link de recuperação para a página inicial.
if (new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery") {
  window.history.replaceState(null, "", `/nova-senha${window.location.hash}`);
}

const queryClient = new QueryClient();
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Rotas públicas usadas pelo fluxo OAuth das integrações (MCP) */}
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
          <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
          <Route path="/" element={<Index />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
