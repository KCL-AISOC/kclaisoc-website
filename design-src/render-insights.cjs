// Refresh the checked-in article lists used when JavaScript is unavailable.
const fs = require('node:fs');
const path = require('node:path');
const { entries, highlights, renderCards, renderLatest, renderOptions } = require('../js/insights.js');

function update(file, fragments) {
  const target = path.resolve(__dirname, '..', file);
  const original = fs.readFileSync(target, 'utf8');
  let html = original;
  for (const [label, markup] of fragments) {
    const start = '<!-- Generated ' + label + ' -->';
    const end = '<!-- End generated ' + label + ' -->';
    const startIndex = html.indexOf(start);
    const endIndex = html.indexOf(end, startIndex);
    if (startIndex < 0 || endIndex < 0) throw new Error('Missing ' + label + ' markers in ' + file);
    const afterStart = startIndex + start.length;
    const indent = html.slice(html.lastIndexOf('\n', startIndex) + 1, startIndex);
    const lines = markup ? indent + markup.replaceAll('\n', '\n' + indent) + '\n' : '';
    html = html.slice(0, afterStart) + '\n' + lines + indent + html.slice(endIndex);
  }
  if (html !== original) fs.writeFileSync(target, html);
}

update('insights.html', [
  ['highlights', renderCards(highlights, 'highlights')],
  ['insights options', renderOptions()],
  ['insights archive', renderCards(entries, 'archive')]
]);
update('index.html', [['latest insights', renderLatest()]]);
