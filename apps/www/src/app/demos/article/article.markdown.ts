/** The document both pages of the comparison show. */
export const ARTICLE = String.raw`
A server receives a request body in pieces. The network cuts it wherever a packet ends, not where a character
ends. In UTF-8 a character takes one to four bytes, so a cut can fall **inside** one.

## The mistake

Decoding each piece on its own looks right, and works in every test written with English text:

~~~js
let text = "";

for await (const chunk of request) {
  text += new TextDecoder().decode(chunk);
}
~~~

If ¡€! is cut after its fourth byte, the first call sees half a euro sign and the second call sees the rest.
Neither half is a character, so each becomes U+FFFD, the replacement character: "�". Nothing throws, and the damaged
text is stored.

## The fix

Use **one** decoder for the whole body, and tell it that more is coming. It keeps the incomplete bytes and joins
them with the next piece:

~~~js
const decoder = new TextDecoder("utf-8");
let text = "";

for await (const chunk of request) {
  text += decoder.decode(chunk, { stream: true });
}
text += decoder.decode();
~~~

The last call flushes what is left. Without it, a body that ends in the middle of a character would lose it in
silence.

| Text | Characters | Bytes |
| --- | ---: | ---: |
| Strata | 6 | 6 |
| Málaga | 6 | 7 |
| 12 € | 4 | 6 |
| 🙂 | 1 | 4 |

## How to test it

A test with small bodies does not find this: they arrive in one piece. Cut the bytes yourself, at every position:

~~~js
const bytes = new TextEncoder().encode("Málaga, 12 €");

for (let cut = 1; cut < bytes.length; cut++) {
  expect(await read([bytes.slice(0, cut), bytes.slice(cut)])).toBe("Málaga, 12 €");
}
~~~

Strata's own body readers had this bug. They now go through one decoder.
`;
