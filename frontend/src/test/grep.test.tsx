import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Highlight } from "../components/Highlight";
import { parseGrep } from "../features/grep/GrepPage";

describe("parseGrep", () => {
  it.each([
    ["fastapi", "fastapi"],
    ['grep "fastapi"', "fastapi"],
    ["grep 'fast api'", "fast api"],
    ['grep -i -n "React"', "React"],
    ['  grep "sin cerrar', "sin cerrar"],
    ["grep", ""],
    ["grepito", "grepito"], // no es el comando: se busca tal cual
  ])("%j → %j", (input, expected) => {
    expect(parseGrep(input)).toBe(expected);
  });
});

describe("Highlight", () => {
  it("marca los rangos [inicio, fin) indicados", () => {
    const { container } = render(<Highlight text="Hola FastAPI y fastapi" ranges={[[5, 12], [15, 22]]} />);
    const marks = [...container.querySelectorAll("mark")].map((m) => m.textContent);
    expect(marks).toEqual(["FastAPI", "fastapi"]);
    expect(container.textContent).toBe("Hola FastAPI y fastapi");
  });

  it("ignora rangos inválidos o solapados", () => {
    const { container } = render(<Highlight text="abcdef" ranges={[[2, 4], [3, 5], [-1, 2], [10, 12], [4, 4]]} />);
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["cd"]);
  });

  it("nunca interpreta el texto como HTML", () => {
    const { container } = render(<Highlight text="<img src=x onerror=alert(1)>" ranges={[[0, 4]]} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("<img src=x onerror=alert(1)>");
  });
});
