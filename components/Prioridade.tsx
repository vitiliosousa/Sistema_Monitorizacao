import {
  HORA_FIM_DIA,
  HORA_INICIO_DIA,
  NOMES_FONTE,
  NOMES_PERIODO,
  PRIORIDADE,
  type Balanco,
  type Periodo,
} from "@/lib/types";
import { estadoFonte } from "./Fontes";
import { Cartao, COR_FONTE } from "./ui";

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const HORARIO: Record<Periodo, string> = {
  dia: `${hh(HORA_INICIO_DIA)}–${hh(HORA_FIM_DIA)}`,
  noite: `${hh(HORA_FIM_DIA)}–${hh(HORA_INICIO_DIA)}`,
};

export function Prioridade({ dados }: { dados: Balanco | null }) {
  const manual = dados?.modo === "MANUAL";
  return (
    <Cartao titulo="Prioridade das fontes">
      {manual && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Modo manual: a prioridade automática está suspensa.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(["dia", "noite"] as const).map((periodo) => {
          const actual = dados?.periodo === periodo;
          return (
            <div
              key={periodo}
              aria-current={actual ? "true" : undefined}
              className={`rounded-lg border p-3 ${actual ? "border-slate-900" : "border-slate-200"}`}
            >
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-sm font-semibold text-slate-900">
                  {NOMES_PERIODO[periodo]}
                  {actual && <span className="ml-1.5 text-xs font-medium text-slate-500">(agora)</span>}
                </span>
                <span className="text-[11px] text-slate-500">{HORARIO[periodo]}</span>
              </div>
              <ol className="space-y-1.5">
                {PRIORIDADE[periodo].map((f, i) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <span className="w-4 shrink-0 tabular-nums text-slate-500">{i + 1}.</span>
                    <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: COR_FONTE[f] }} />
                    <span className="min-w-0">
                      <span className={actual && dados.fonte === f ? "font-semibold text-slate-900" : "text-slate-700"}>
                        {NOMES_FONTE[f]}
                      </span>
                      {actual && <span className="block text-xs text-slate-500">{estadoFonte(dados, f)}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </Cartao>
  );
}
