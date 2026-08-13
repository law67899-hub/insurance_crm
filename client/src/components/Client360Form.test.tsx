import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Client360Form from "./Client360Form";

describe("Client360Form contact fields", () => {
  it("renders the company phone field with the existing value", () => {
    const markup = renderToStaticMarkup(
      <Client360Form
        initialData={{
          client: {
            name: "合成客戶",
            companyPhone: "02-1234-5678",
            occupation: "內勤人員",
            occupationGrade: "1",
          },
        }}
        onSubmit={async () => undefined}
        onCancel={() => undefined}
      />
    );

    expect(markup).toContain("公司電話");
    expect(markup).toContain('value="02-1234-5678"');
    expect(markup.indexOf("身分證字號")).toBeLessThan(markup.indexOf("生日"));
    expect(markup).toContain("生日（民國）");
    expect(markup).toContain("職業類別／職級（台灣職業分類表）");
    expect(markup).not.toContain("職業職級</label>");
  });

  it("renders the maintainable Client 360 section order without mojibake", () => {
    const markup = renderToStaticMarkup(
      <Client360Form
        initialData={{
          client: { name: "合成客戶" },
          financialProfile: {},
          addresses: [],
          assets: [],
        }}
        onSubmit={async () => undefined}
        onCancel={() => undefined}
      />
    );

    const sections = [
      'data-client360-section="basic"',
      'data-client360-section="addresses"',
      'data-client360-section="occupation"',
      'data-client360-section="financial"',
      'data-client360-section="assets"',
      'data-client360-section="notes"',
    ];

    sections.forEach(section => expect(markup).toContain(section));
    sections.slice(1).forEach((section, index) => {
      expect(markup.indexOf(sections[index])).toBeLessThan(
        markup.indexOf(section)
      );
    });

    [
      "基本資料",
      "地址",
      "經歷／學歷",
      "財務狀況",
      "資產與貸款明細",
      "備註",
    ].forEach(label => expect(markup).toContain(label));
  });
});
