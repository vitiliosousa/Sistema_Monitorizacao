import { autonomiaHoras, estadoBateria, razaoDaFonte } from "@/lib/derivados";
import { duracao, energia, num } from "@/lib/format";
import {
  AUTONOMIA_REFERENCIA_H,
  CAPACIDADE_BAT_AH,
  NOMES_FONTE,
  NOMES_PERIODO,
  RELE_FONTE,
  SOC_MINIMO,
  SOC_RETOMA,
  TENSAO_NOMINAL_BAT,
  type Balanco,
} from "@/lib/types";
import { Cartao, COR, COR_FONTE, COR_SOBRE_FONTE, Origem, Valor } from "./ui";

export function FonteActiva({ dados }: { dados: Balanco | null }) {
  return (
    <Cartao titulo="Fonte activa">
      {dados ? (
        <div className="flex items-start gap-4">
          <div
            className="flex size-14 shrink-0 items-center justify-center rounded-xl text-xl font-bold"
            style={{ background: COR_FONTE[dados.fonte], color: COR_SOBRE_FONTE[dados.fonte] }}
          >
            {RELE_FONTE[dados.fonte]}
          </div>
          <div className="min-w-0">
            <div className="text-lg font-semibold text-slate-900">{NOMES_FONTE[dados.fonte]}</div>
            <div className="text-xs text-slate-500">
              Relé {RELE_FONTE[dados.fonte]} fechado · {NOMES_PERIODO[dados.periodo].toLowerCase()} · modo{" "}
              <strong className="text-slate-700">
                {dados.modo === "AUTO" ? "automático" : "manual"}
              </strong>
            </div>
            <p className="mt-1.5 text-sm text-slate-700">{razaoDaFonte(dados)}</p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500">A aguardar dados…</p>
      )}
    </Cartao>
  );
}

export function BateriaECarga({ dados }: { dados: Balanco | null }) {
  const d = dados;
  const dash = "—";
  const restante = d && d.ok_bat ? autonomiaHoras(d.soc, d.p_carga) : null;
  const cheia = d ? autonomiaHoras(100, d.p_carga) : null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Cartao titulo="Bateria">
        <div className="grid grid-cols-3 gap-3">
          <Valor rotulo="Tensão" valor={d ? num(d.v_bat, 2) : dash} unidade="V" origem="medida" />
          <Valor rotulo="Corrente" valor={d ? num(d.i_bat, 2) : dash} unidade="A" origem="medida" />
          <Valor rotulo="Potência" valor={d ? num(d.p_bat, 1) : dash} unidade="W" origem="medida" />
        </div>
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <Origem tipo="estimada" />
              Estado de carga (SoC)
            </span>
            <span>{d ? (d.ok_bat ? estadoBateria(d) : "sem leitura") : dash}</span>
          </div>
          <div className="relative h-5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${d ? d.soc : 0}%`,
                background: d && d.soc <= SOC_MINIMO ? "#dc2626" : COR.bat,
              }}
            />
            {[SOC_MINIMO, SOC_RETOMA].map((l) => (
              <div
                key={l}
                className="absolute inset-y-0 w-px bg-slate-700/60"
                style={{ left: `${l}%` }}
                title={`Limite ${l} %`}
              />
            ))}
          </div>
          <div className="relative mt-0.5 h-4 text-[10px] text-slate-500">
            <span className="absolute -translate-x-1/2" style={{ left: `${SOC_MINIMO}%` }}>
              {SOC_MINIMO} %
            </span>
            <span className="absolute -translate-x-1/2" style={{ left: `${SOC_RETOMA}%` }}>
              {SOC_RETOMA} %
            </span>
          </div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900">
            {d ? num(d.soc, 0) : dash}
            <span className="ml-1 text-sm font-normal text-slate-500">%</span>
          </div>
        </div>
        <div className="mt-3 border-t border-slate-100 pt-3">
          <Valor
            rotulo={`Autonomia restante (até ${SOC_MINIMO} %)`}
            valor={restante === null ? dash : duracao(restante)}
            origem="estimada"
          />
          {cheia !== null && (
            <p className={`mt-1 text-xs ${cheia < AUTONOMIA_REFERENCIA_H ? "text-amber-700" : "text-slate-500"}`}>
              Com a bateria cheia: {duracao(cheia)} com a carga actual (
              {cheia < AUTONOMIA_REFERENCIA_H ? "abaixo" : "cumpre"} a referência de {AUTONOMIA_REFERENCIA_H} h).
              Bateria de {CAPACIDADE_BAT_AH} Ah / {TENSAO_NOMINAL_BAT} V.
            </p>
          )}
        </div>
      </Cartao>

      <Cartao titulo="Carga">
        <div className="grid grid-cols-2 gap-3">
          <Valor rotulo="Potência" valor={d ? num(d.p_carga, 0) : dash} unidade="W" origem="estimada" />
          <Valor rotulo="Energia acumulada" valor={d ? energia(d.e_carga) : dash} origem="estimada" />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Sem medidor AC no protótipo: a potência é a indicada pelo utilizador.
        </p>
      </Cartao>
    </div>
  );
}
