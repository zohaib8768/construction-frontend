import {render, screen, within} from "@testing-library/react";
import {expect, test} from "vitest";
import {AgentMarkdown, AgentSources} from "@/components/agent-markdown";

test("renders headings, nested lists, tables and emphasis as elements", () => {
 const text = [
  "### Typical starter rate library",
  "The **concept** is saved; no `schedule` exists _yet_.",
  "",
  "- Concrete",
  "  - PCC",
  "  - RCC",
  "- Masonry",
  "",
  "1. Prepare an estimate",
  "2. Build a schedule",
  "",
  "| Item | Value |",
  "| --- | ---: |",
  "| Gross floor area | 56 m² |",
 ].join("\n");
 const {container} = render(<AgentMarkdown text={text} />);
 expect(screen.getByRole("heading", {name: "Typical starter rate library"})).toBeInTheDocument();
 expect(screen.getByText("concept").tagName).toBe("STRONG");
 expect(screen.getByText("schedule").tagName).toBe("CODE");
 expect(screen.getByText("yet").tagName).toBe("EM");
 // Nested items stay nested under their parent instead of flattening.
 const concrete = screen.getByText("Concrete").closest("li")!;
 expect(within(concrete).getAllByRole("listitem").map(item => item.textContent)).toEqual(["PCC", "RCC"]);
 expect(container.querySelectorAll(":scope > div > ul > li")).toHaveLength(2);
 expect(container.querySelectorAll("ol > li")).toHaveLength(2);
 const table = screen.getByRole("table");
 expect(within(table).getByRole("columnheader", {name: "Item"})).toBeInTheDocument();
 expect(within(table).getByRole("cell", {name: "56 m²"})).toBeInTheDocument();
});

test("web links open safely in a new tab; raw HTML, images and script links never render", () => {
 const {container} = render(<AgentMarkdown text={'<img src=x onerror="alert(1)"> Rates from [PBS](https://www.pbs.gov.pk/prices) and [bad](javascript:alert(1)). ![x](https://example.com/x.png)'} />);
 const link = screen.getByRole("link", {name: "PBS"});
 expect(link).toHaveAttribute("href", "https://www.pbs.gov.pk/prices");
 expect(link).toHaveAttribute("target", "_blank");
 expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
 expect(container.querySelectorAll("a")).toHaveLength(1);
 expect(container.querySelector("img")).toBeNull();
 expect(container.querySelector("[onerror]")).toBeNull();
 expect(container.textContent).toContain('<img src=x onerror="alert(1)">'); // Shown, never interpreted.
 expect(container.textContent).toContain("bad");
});

test("snake_case words are not italicised and streaming adds a caret class", () => {
 const {container} = render(<AgentMarkdown text={"Called list_model_versions."} streaming />);
 expect(container.querySelector("em")).toBeNull();
 expect(container.firstElementChild).toHaveClass("agent-markdown", "is-streaming");
});

test("sources list only web links, labelled by title and site", () => {
 render(<AgentSources sources={[
  {url: "https://www.example.com/cement", title: "Cement prices 2026"},
  {url: "https://example.org/steel", title: "https://example.org/steel"},
  {url: "javascript:alert(1)", title: "bad"},
 ]} />);
 const nav = screen.getByRole("navigation", {name: "Web sources"});
 const links = within(nav).getAllByRole("link");
 expect(links).toHaveLength(2);
 expect(links[0]).toHaveTextContent("Cement prices 2026example.com");
 expect(links[1]).toHaveTextContent("example.orgexample.org");
 expect(links[0]).toHaveAttribute("target", "_blank");
});

test("inline web citations render as compact source chips without brackets; ordinary links stay links", () => {
 const {container} = render(<AgentMarkdown text={"- OPC cement is about **Rs 1,600** per bag. ([olx.com.pk](https://www.olx.com.pk/q-lahore?utm_source=openai))\n- See [the PBS price index](https://www.pbs.gov.pk/prices)."} />);
 const cite = screen.getByRole("link", {name: "olx.com.pk"});
 expect(cite).toHaveClass("agent-cite");
 expect(cite).toHaveAttribute("rel", "noopener noreferrer nofollow");
 expect(container.textContent).not.toContain("(olx.com.pk)");
 expect(screen.getByRole("link", {name: "the PBS price index"})).not.toHaveClass("agent-cite");
});
