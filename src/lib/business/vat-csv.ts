type Cell = string | { amount: string };

export function encodeVatCsv(rows: Cell[][]) {
  return (
    rows
      .map((row) =>
        row
          .map((cell) => {
            if (typeof cell !== "string") return cell.amount;
            const value =
              /^[=+\-@＝＋－＠]/u.test(cell.trimStart()) || /^[\t\r\n]/u.test(cell)
                ? "'" + cell
                : cell;
            return '"' + value.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}
