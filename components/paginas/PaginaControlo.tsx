"use client";

import { Comandos } from "../Comandos";
import { FonteActiva } from "../Medicoes";
import { useMonitorContext } from "../MonitorProvider";
import { Prioridade } from "../Prioridade";
import { Cartao } from "../ui";

const REGRAS = [
  "De dia a prioridade é PV, eólica e EDM; de noite é eólica, bateria e EDM.",
  "PV e eólica entram quando cobrem 110 % da carga e mantêm-se enquanto cobrirem 90 %.",
  "Ao trocar de fonte, os quatro relés abrem, esperam 200 ms e só então fecha o escolhido (interbloqueio).",
  "Tempo mínimo de 10 s entre trocas; a saída da bateria no mínimo é imediata.",
  "Em modo manual, o ESP32 recusa a bateria se o SoC estiver no mínimo ou o sensor falhar.",
  "Falha de sensor: a fonte associada deixa de ser usada e a carga passa à fonte seguinte.",
  "Sem Wi-Fi ou servidor, o controlo dos relés continua a funcionar localmente.",
];

export function PaginaControlo() {
  const { ultima, wsLigado, esp, comando, enviarComando } = useMonitorContext();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <FonteActiva dados={ultima} />
        <Comandos dados={ultima} ligado={wsLigado && esp !== "offline"} comando={comando} enviar={enviarComando} />
      </div>
      <div className="flex flex-col gap-4">
        <Prioridade dados={ultima} />
        <Cartao titulo="Regras de decisão e segurança do ESP32">
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
            {REGRAS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Cartao>
      </div>
    </div>
  );
}
