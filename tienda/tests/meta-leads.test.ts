import { describe, expect, it } from "vitest";
import { csvRowToLead, parseDelimited, parseFieldData } from "@/lib/meta-leads-parse";

describe("leads de Meta", () => {
  it("mapea field_data del webhook", () => {
    const r = parseFieldData([
      { name: "full_name", values: ["Ana Pérez"] },
      { name: "email", values: ["ANA@MAIL.COM"] },
      { name: "phone_number", values: ["+5491122223333"] },
      { name: "qué_modelo_te_interesa", values: ["V1000"] },
      { name: "superficie_del_jardín", values: ["800 m2"] },
    ]);
    expect(r).toEqual({ name: "Ana Pérez", email: "ana@mail.com", phone: "+5491122223333", productInterest: "V1000", message: "superficie del jardín: 800 m2" });
  });

  it("une nombre y apellido", () => {
    expect(parseFieldData([{ name: "first_name", values: ["Ana"] }, { name: "last_name", values: ["Pérez"] }]).name).toBe("Ana Pérez");
  });

  it("parsea el CSV exportado (tab, comillas, BOM) y arma el lead", () => {
    const tsv = "﻿id\tcreated_time\tad_name\tcampaign_name\tform_name\tfull_name\temail\tphone_number\n" +
      'l:123\t2026-11-20T10:00:00-03:00\tAnuncio 1\tVerano\tConsulta\t"Juan, Pérez"\tjuan@x.com\tp:+5491100000000\n';
    const rows = parseDelimited(tsv);
    expect(rows).toHaveLength(1);
    const lead = csvRowToLead(rows[0]!);
    expect(lead.externalId).toBe("meta:123");
    expect(lead.name).toBe("Juan, Pérez");
    expect(lead.phone).toBe("+5491100000000");
    expect(lead.campaign).toBe("Verano");
    expect(lead.message).toBeNull();
    expect(lead.createdAt?.toISOString()).toBe("2026-11-20T13:00:00.000Z");
  });

  it("CSV con comas", () => {
    const rows = parseDelimited('email,full_name\n"a@b.com","Ana"\n');
    expect(rows[0]).toEqual({ email: "a@b.com", full_name: "Ana" });
  });
});
