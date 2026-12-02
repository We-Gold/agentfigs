/** Print one error line for a figure, naming the format unless it applies to all of them. */
export function printError(slug, format, message) {
  const label = format && format !== 'all' ? ` (${format})` : '';
  console.log(`error  ${slug}${label}: ${message}`);
}

/** Print each distinct warning once, naming the formats it affects when that's not every file written. */
export function printWarnings(slug, warningsByFormat) {
  const written = Object.keys(warningsByFormat);

  for (const { message, formats } of groupWarnings(warningsByFormat)) {
    const label = formats.length < written.length ? ` (${formats.join(', ')})` : '';
    console.log(`warn   ${slug}${label}: ${message}`);
  }
}

/** Turn warnings listed per format into distinct messages, each with the formats it applies to. */
export function groupWarnings(warningsByFormat) {
  const groups = new Map();

  for (const [format, warnings] of Object.entries(warningsByFormat)) {
    for (const message of warnings) {
      if (!groups.has(message)) groups.set(message, []);
      groups.get(message).push(format);
    }
  }
  return [...groups].map(([message, formats]) => ({ message, formats }));
}
