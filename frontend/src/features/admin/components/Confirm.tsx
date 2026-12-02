import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Modal";

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const Ctx = createContext<ConfirmFn | null>(null);

/** `const ok = await confirm({...})`: confirmación antes de acciones destructivas. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(v: boolean) => void>(null);

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o);
    return new Promise<boolean>((res) => {
      resolver.current = res;
    });
  }, []);

  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Modal
        open={!!opts}
        title={opts?.title ?? ""}
        onClose={() => close(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => close(false)} autoFocus>
              Cancelar
            </button>
            <button type="button" className={`btn ${opts?.danger ? "btn-danger" : "btn-primary"}`} onClick={() => close(true)}>
              {opts?.confirmLabel ?? "Confirmar"}
            </button>
          </>
        }
      >
        <div className="confirm-msg">{opts?.message}</div>
      </Modal>
    </Ctx.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const c = useContext(Ctx);
  if (!c) throw new Error("useConfirm fuera de ConfirmProvider");
  return c;
}
