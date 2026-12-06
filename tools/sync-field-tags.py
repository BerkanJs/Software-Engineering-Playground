# Writes the <script> tags for field notes into index.html (between the FIELD markers).
import glob, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(root, 'index.html'); s = open(p, encoding='utf-8').read()
ids = sorted(os.path.basename(f)[6:-3] for f in glob.glob(os.path.join(root, 'assets/field/field-*.js')))
notes = ''.join(f'  <script src="assets/theory/theory-{i}.js"></script>\n' for i in ids if os.path.exists(os.path.join(root, f'assets/theory/theory-{i}.js')))
notes += ''.join(f'  <script src="assets/field/field-{i}.js"></script>\n' for i in ids)
flows = ''.join(f'  <script src="assets/flows/flows-{i}.js"></script>\n' for i in ids if os.path.exists(os.path.join(root, f'assets/flows/flows-{i}.js')))
s = re.sub(r'  <!-- FIELD-NOTES -->\n(?:  <script src="assets/(?:theory|field)/[^"]+"></script>\n)*', '  <!-- FIELD-NOTES -->\n' + notes, s)
s = re.sub(r'  <!-- FIELD-FLOWS -->\n(?:  <script src="assets/flows/[^"]+"></script>\n)*', '  <!-- FIELD-FLOWS -->\n' + flows, s)
open(p, 'w', encoding='utf-8').write(s)
print('field notes:', ' '.join(ids))
