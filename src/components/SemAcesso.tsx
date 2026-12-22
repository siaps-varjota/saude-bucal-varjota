import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const TEXTOS = {
  aguardando: {
    titulo: "Conta aguardando liberação",
    texto: "Peça ao administrador para liberar o e-mail abaixo no painel de Saúde Bucal.",
  },
  pausado: {
    titulo: "Acesso pausado",
    texto: "O administrador pausou o acesso desta conta. Fale com ele para reativar.",
  },
  negado: {
    titulo: "Acesso negado",
    texto: "O administrador não autorizou esta conta. Se for engano, fale com ele.",
  },
  erro: {
    titulo: "Não foi possível conferir o acesso",
    texto: "Verifique sua internet e tente de novo.",
  },
};

interface SemAcessoProps {
  motivo: keyof typeof TEXTOS;
  email: string;
  onTentar: () => void;
  onSair: () => void;
}

export const SemAcesso = ({ motivo, email, onTentar, onSair }: SemAcessoProps) => (
  <div className="min-h-screen flex items-center justify-center bg-background p-4">
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{TEXTOS[motivo].titulo}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>{TEXTOS[motivo].texto}</p>
        <p className="font-medium text-foreground break-all">{email}</p>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onTentar}>Tentar de novo</Button>
          <Button className="flex-1" variant="outline" onClick={onSair}>Sair</Button>
        </div>
      </CardContent>
    </Card>
  </div>
);
