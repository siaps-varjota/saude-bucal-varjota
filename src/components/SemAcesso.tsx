import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SemAcessoProps {
  /** true = não deu para conferir a conta; false = conta ainda sem liberação. */
  erro: boolean;
  email: string;
  onTentar: () => void;
  onSair: () => void;
}

export const SemAcesso = ({ erro, email, onTentar, onSair }: SemAcessoProps) => (
  <div className="min-h-screen flex items-center justify-center bg-background p-4">
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{erro ? "Não foi possível conferir o acesso" : "Conta aguardando liberação"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>
          {erro
            ? "Verifique sua internet e tente de novo."
            : "Peça ao administrador para liberar o e-mail abaixo no painel de Saúde Bucal."}
        </p>
        <p className="font-medium text-foreground break-all">{email}</p>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onTentar}>Tentar de novo</Button>
          <Button className="flex-1" variant="outline" onClick={onSair}>Sair</Button>
        </div>
      </CardContent>
    </Card>
  </div>
);
