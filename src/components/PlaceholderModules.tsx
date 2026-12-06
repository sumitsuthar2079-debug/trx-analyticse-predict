import { Cpu, Lock } from 'lucide-react';
import type { EnginePlaceholderStatus } from '../../shared/types.ts';

interface PlaceholderModulesProps {
  patternEngine?: EnginePlaceholderStatus;
  trxEngine?: EnginePlaceholderStatus;
}

export function PlaceholderModules({ patternEngine, trxEngine }: PlaceholderModulesProps) {
  const modules = [
    patternEngine ?? {
      moduleId: 'pattern-engine',
      name: 'Pattern & Prediction Engine',
      status: 'AWAITING_ORIGINAL_SPEC',
      message:
        'Preserved as an untouched integration placeholder. Original pattern weights, sequence rules, thresholds, and lock deadline will be wired without modification once provided.',
      preservedUntouched: true,
    },
    trxEngine ?? {
      moduleId: 'trx-blockchain-engine',
      name: 'TRX Blockchain & Hash Verification Engine',
      status: 'AWAITING_ORIGINAL_SPEC',
      message:
        'Preserved as an untouched integration placeholder. Original period-to-block mapping, block gap rules, and hash matching logic will be wired without modification once provided.',
      preservedUntouched: true,
    },
  ];

  return (
    <section id="modules" aria-labelledby="modules-heading" className="space-y-4">
      <div>
        <h2 id="modules-heading" className="text-base font-semibold text-[#F2EDE5]">
          Preserved Calculation Placeholders
        </h2>
        <p className="text-xs text-[#777487]">
          Calculation rules, weights, and period-to-block mappings remain strictly uninvented until approved specifications arrive.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {modules.map((mod) => (
          <div
            key={mod.moduleId}
            className="glass-panel flex flex-col justify-between rounded-2xl p-5"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D6B879]/22 bg-[#111019]/75 text-[#9A8CFF]">
                    {mod.moduleId === 'pattern-engine' ? (
                      <Cpu className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[#F2EDE5]">{mod.name}</h3>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-medium text-[#D6B879]">
                  Awaiting Spec
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#777487]">{mod.message}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#D6B879]/15 pt-3 text-xs text-[#777487]">
              <span>Status: Awaiting Original Spec</span>
              <span className="font-mono text-[#39B98A]">0 Invented Rules</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
