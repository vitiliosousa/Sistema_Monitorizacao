import type { ReactNode } from "react";
import { disponibilidade, type Disponibilidade } from "@/lib/prioridade";
import { energia, num } from "@/lib/format";
import { NOMES_PERIODO, PRIORIDADE, type Balanco, type Fonte } from "@/lib/types";
import { Cartao, COR_FONTE, Valor } from "./ui";

const TEXTO: Record<Disponibilidade, string> = {
  disponivel: "Disponível",
  insuficiente: "Insuficiente",
  "sem-leitura": "Sem leitura",
  "soc-baixo": "SoC baixo",
};

/** Estado de uma fonte, tal como é mostrado ao utilizador. */
export function estadoFonte(d: Balanco, f: Fonte): string {
  if (d.fonte === f) return "A alimentar a carga";
  if (!PRIORIDADE[d.periodo].includes(f)) {
    return `Fora da prioridade (${NOMES_PERIODO[d.periodo].toLowerCase()})`;
  }
  const estado = disponibilidade(f, d);
  return f === 4 ? "Em retaguarda" : TEXTO[estado];
}

function CartaoFonte({
  fonte,
  titulo,
  dados,
  children,
}: {
  fonte: Fonte;
  titulo: string;
  dados: Balanco | null;
  children: ReactNode;
}) {
  const activa = dados?.fonte === fonte;
  const posicao = dados ? PRIORIDADE[dados.periodo].indexOf(fonte) + 1 : 0;
  return (
    <Cartao
      titulo={titulo}
      className="border-t-4"
      estilo={{ borderTopColor: COR_FONTE[fonte] }}
      accao={
        posicao > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
            {posicao}.ª prioridade
          </span>
        )
      }
    >
      {children}
      <p className="mt-3 flex items-center gap-2 text-sm">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: activa ? COR_FONTE[fonte] : "#cbd5e1" }}
        />
        <span className={activa ? "font-semibold text-slate-900" : "text-slate-600"}>
          {dados ? estadoFonte(dados, fonte) : "A aguardar dados…"}
        </span>
      </p>
    </Cartao>
  );
}

/** As três fontes de energia: PV, eólica e EDM. */
export function FontesPrincipais({ dados }: { dados: Balanco | null }) {
  const d = dados;
  const dash = "—";
  const geradores = [
    { fonte: 1 as const, titulo: "Solar fotovoltaica (PV)", v: d?.v_pv, i: d?.i_pv, p: d?.p_pv, e: d?.e_pv_ger },
    { fonte: 2 as const, titulo: "Eólica", v: d?.v_eol, i: d?.i_eol, p: d?.p_eol, e: d?.e_eol_ger },
  ];
  const valor = (x: number | undefined, casas: number) => (x === undefined ? dash : num(x, casas));
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {geradores.map((g) => (
        <CartaoFonte key={g.fonte} fonte={g.fonte} titulo={g.titulo} dados={d}>
          <div className="grid grid-cols-3 gap-3">
            <Valor rotulo="Potência" valor={valor(g.p, 1)} unidade="W" origem="medida" />
            <Valor rotulo="Tensão" valor={valor(g.v, 2)} unidade="V" origem="medida" />
            <Valor rotulo="Corrente" valor={valor(g.i, 2)} unidade="A" origem="medida" />
          </div>
          <div className="mt-3">
            <Valor rotulo="Energia gerada" valor={g.e === undefined ? dash : energia(g.e)} origem="medida" />
          </div>
        </CartaoFonte>
      ))}
      <CartaoFonte fonte={4} titulo="EDM (rede)" dados={d}>
        <div className="grid grid-cols-3 gap-3">
          <Valor rotulo="Potência" valor={valor(d?.p_edm, 1)} unidade="W" origem="estimada" />
        </div>
        <div className="mt-3">
          <Valor rotulo="Energia fornecida" valor={d ? energia(d.e_edm) : dash} origem="estimada" />
        </div>
      </CartaoFonte>
    </div>
  );
}
