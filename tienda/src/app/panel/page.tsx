import { redirect } from "next/navigation";

/** El inicio del panel es la lista "Hoy": ahí están el resumen del mes y todo lo pendiente. */
export default function PanelHome() {
  redirect("/panel/hoy");
}
