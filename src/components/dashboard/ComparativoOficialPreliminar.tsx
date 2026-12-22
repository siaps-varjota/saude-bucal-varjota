import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FonteBadge } from "@/components/dashboard/FonteBadge";
import type { Conceito } from "@/hooks/useResultadoFinal";
import type { OficialData } from "@/hooks/useOficialData";
import {
  type FontesPreliminares, type ValorComparado, mesesDoComparativo, montarComparativo, preliminarDoMes, rotuloMes,
} from "@/lib/comparativoOficial";

const CONCEITO: Record<Conceito, { label: string; classe: string }> = {
  otimo: { label: "Ótimo", classe: "bg-blue-100 text-blue-700 border-blue-200" },
  bom: { label: "Bom", classe: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  suficiente: { label: "Suficiente", classe: "bg-amber-100 text-amber-700 border-amber-200" },
  regular: { label: "Regular", classe: "bg-red-100 text-red-700 border-red-200" },
  none: { label: "Zerado", classe: "bg-muted text-muted-foreground border-border" },
};

const fmt = (n: number, casas = 2) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const fmtDif = (n: number) => {
  const r = Number(n.toFixed(2));
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${fmt(Math.abs(r))} p.p.`;
};

const Valor = ({ valor }: { valor: ValorComparado | null }) =>
  valor === null ? (
    <span className="text-muted-foreground">Sem dado</span>
  ) : (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <div>
        <div className="font-semibold tabular-nums">{fmt(valor.porcentagem)}%</div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {fmt(valor.numerador, 0)} / {fmt(valor.denominador, 0)}
        </div>
      </div>
      <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${CONCEITO[valor.conceito].classe}`}>
        {CONCEITO[valor.conceito].label}
      </span>
    </div>
  );

interface Props extends FontesPreliminares {
  equipeOptions: string[];
  oficialData?: OficialData;
}

export const ComparativoOficialPreliminar = ({
  patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients,
  denominadorB1Data, dadosMensais, escovacao, equipeOptions, oficialData,
}: Props) => {
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null);
  const [equipe, setEquipe] = useState("all");

  const meses = useMemo(() => mesesDoComparativo(oficialData), [oficialData]);
  // Abre no mês mais recente que já tem resultado oficial.
  const mes = meses.some((m) => m.mes === mesEscolhido)
    ? mesEscolhido!
    : (meses.find((m) => m.temOficial) ?? meses[0]).mes;
  const posicao = meses.findIndex((m) => m.mes === mes);
  const temOficial = meses[posicao].temOficial;

  const preliminares = useMemo(
    () => preliminarDoMes({
      patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients,
      denominadorB1Data, dadosMensais, escovacao,
    }, mes),
    [patients, tratamentoPatients, tab3Patients, tab4Patients, tab5Patients, tab6Patients, denominadorB1Data, dadosMensais, escovacao, mes],
  );
  const linhas = useMemo(
    () => montarComparativo(preliminares, oficialData, mes, equipe, escovacao?.meses),
    [preliminares, oficialData, mes, equipe, escovacao],
  );

  const comparaveis = linhas.filter((l) => l.mesmoConceito !== null);
  const iguais = comparaveis.filter((l) => l.mesmoConceito).length;

  return (
    <Card className="shadow-xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle className="text-lg">Resultado oficial × preliminar</CardTitle>
            <p className="text-sm text-muted-foreground">
              {comparaveis.length > 0 ? (
                <>Em {rotuloMes(mes)}, <strong>{iguais} de {comparaveis.length}</strong> indicadores ficaram com o mesmo conceito.</>
              ) : temOficial ? (
                <>Sem dados dos dois lados para comparar em {rotuloMes(mes)}.</>
              ) : (
                <>O resultado oficial de {rotuloMes(mes)} ainda não está na planilha.</>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                variant="outline" size="icon" className="h-9 w-9" aria-label="Mês anterior"
                disabled={posicao >= meses.length - 1} onClick={() => setMesEscolhido(meses[posicao + 1].mes)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select value={mes} onValueChange={setMesEscolhido}>
                <SelectTrigger className="h-9 w-[190px]" aria-label="Mês do comparativo"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {meses.map((m) => (
                    <SelectItem key={m.mes} value={m.mes}>
                      {rotuloMes(m.mes)}{m.temOficial ? "" : " (sem oficial)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline" size="icon" className="h-9 w-9" aria-label="Próximo mês"
                disabled={posicao <= 0} onClick={() => setMesEscolhido(meses[posicao - 1].mes)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Select value={equipe} onValueChange={setEquipe}>
              <SelectTrigger className="h-9 w-[230px]" aria-label="Equipe do comparativo"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as equipes</SelectItem>
                {equipeOptions.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4">Indicador</th>
              <th className="py-2 pr-4"><FonteBadge fonte="preliminar" /></th>
              <th className="py-2 pr-4"><FonteBadge fonte="oficial" /></th>
              <th className="py-2 pr-4">Diferença</th>
              <th className="py-2 pr-4">Conceito</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.codigo} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                <td className="py-2 pr-4 font-medium">{l.codigo} · {l.label}</td>
                <td className="py-2 pr-4"><Valor valor={l.preliminar} /></td>
                <td className="py-2 pr-4"><Valor valor={l.oficial} /></td>
                <td className="py-2 pr-4 font-semibold tabular-nums whitespace-nowrap">
                  {l.diferenca === null ? "–" : fmtDif(l.diferenca)}
                </td>
                <td className="py-2 pr-4 whitespace-nowrap">
                  {l.mesmoConceito === null ? "–" : l.mesmoConceito ? (
                    <span className="text-muted-foreground">Igual</span>
                  ) : (
                    <span className="font-semibold text-destructive">Mudou</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">
          Diferença = oficial − preliminar, em pontos percentuais. Na Taxa de Exodontias, percentual menor costuma ser
          melhor. No preliminar, o denominador de B1 e B4 é a população atual da planilha, não a do mês escolhido.
          {equipe === "all" && " Em Todas as equipes, entram só as que têm dado oficial e preliminar no mês."}
        </p>
      </CardContent>
    </Card>
  );
};
