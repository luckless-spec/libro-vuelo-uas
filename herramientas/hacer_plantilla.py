"""Crea plantilla/plantilla-vacia.xlsx a partir de un libro real, que nunca entra en el repositorio.
Uso: python3 -I herramientas/hacer_plantilla.py /ruta/al/original.xlsx
Quita todos los datos, une los aterrizajes en una columna (elimina K) y deja una fila
modelo por posición: 5 primera, 6 cuerpo, 7 última; 8 a 12, totales y firma."""
import re, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); f = {n: z.read(n) for n in z.namelist()}
t = lambda n: f[n].decode('utf8')
h1, h2, ss = t('xl/worksheets/sheet1.xml'), t('xl/worksheets/sheet2.xml'), t('xl/sharedStrings.xml')
filas = lambda x: {int(m[1]): m[0] for m in re.finditer(r'<row r="(\d+)"[^>]*?(?:/>|>.*?</row>)', x, re.S)}
vacia = lambda x: re.sub(r'<c r="(\w+)" s="(\d+)"[^>]*(?<!/)>.*?</c>', r'<c r="\1" s="\2"/>', x, flags=re.S)
num = lambda x, a, b: re.sub(r'(r="[A-Z]*)%d"' % a, r'\g<1>%d"' % b, x)
def quitar_k(x):  # elimina la columna K y desplaza L..V una a la izquierda
    x = re.sub(r'<c r="K\d+"[^>]*?(?:/>|>.*?</c>)', '', x, flags=re.S)
    return re.sub(r'<c r="([L-V])(\d+)"', lambda m: f'<c r="{chr(ord(m[1])-1)}{m[2]}"', x)
r = filas(h2)
cab = [quitar_k(r[i]) for i in (1, 2, 3, 4)]
cab[2] = re.sub(r'<c r="J3" s="\d+"', '<c r="J3" s="34"', cab[2])
cab[3] = re.sub(r'<c r="J4"[^>]*(?<!/)>.*?</c>', '<c r="J4" s="41"/>', cab[3])
cuerpo = [num(quitar_k(vacia(r[a])), a, b) for a, b in ((5, 5), (24, 6), (51, 7))]
pie = [num(quitar_k(re.sub(r'<f>.*?</f>|<v></v>', '', r[a]) if a > 52 else r[a]), a, a - 44) for a in range(52, 57)]
pie = [re.sub(r'(<c r="[G-T]\d+" s="\d+")[^>]*(?<!/)>.*?</c>', r'\1/>', p, flags=re.S) for p in pie]
# La última fila del original tiene fecha y horas sin formato: se crean estilos con su borde
st = t('xl/styles.xml'); m = re.search(r'<cellXfs count="(\d+)">(.*?)</cellXfs>', st, re.S)
xfs = re.findall(r'<xf [^>]*/>|<xf .*?</xf>', m[2], re.S)
assert len(xfs) == int(m[1])
fmt = lambda i: re.search(r'numFmtId="(\d+)"', xfs[i])[1]
estilo = lambda cel: int(re.search(r'<c r="%s7" s="(\d+)"' % cel, cuerpo[2])[1])
modelo = lambda cel: int(re.search(r'<c r="%s6" s="(\d+)"' % cel, cuerpo[1])[1])
for cel in 'ACDHIMN':
    if fmt(estilo(cel)) != fmt(modelo(cel)):
        xfs.append(re.sub(r'numFmtId="\d+"', f'numFmtId="{fmt(modelo(cel))}" applyNumberFormat="1"', re.sub(r' applyNumberFormat="\d"', '', xfs[estilo(cel)])))
        cuerpo[2] = re.sub(r'(<c r="%s7" s=")\d+' % cel, r'\g<1>%d' % (len(xfs) - 1), cuerpo[2])
f['xl/styles.xml'] = (st[:m.start()] + f'<cellXfs count="{len(xfs)}">' + ''.join(xfs) + '</cellXfs>' + st[m.end():]).encode()
def col(m):
    a, b, w = int(m[1]), int(m[2]), m[3]
    if a == 11: return ''
    return f'<col customWidth="1" min="{a-(a>11)}" max="{b-(b>11)}" width="{w}"/>'
h2 = re.sub(r'<col customWidth="1" min="(\d+)" max="(\d+)" width="([\d.]+)"/>', col, h2)
h2 = re.sub(r'<sheetData>.*</sheetData>', lambda _: '<sheetData>' + ''.join(cab + cuerpo + pie) + '</sheetData>', h2, flags=re.S)
un = 'K3:K4 L4:N4 O4:P4 Q4:R4 S4:T4 U8:U12 A3:A4 B3:B4 C3:D3 G3:I3 J3:J4 L3:T3 U3:U4'.split()
h2 = re.sub(r'<mergeCells.*</mergeCells>', f'<mergeCells count="{len(un)}">' + ''.join(f'<mergeCell ref="{x}"/>' for x in un) + '</mergeCells>', h2, flags=re.S)
p = filas(h1)
for i in (4, 5, 6, 7, 8, 9, 10, 11): p[i] = re.sub(r'<c r="(B\d+)" s="(\d+)"[^>]*(?<!/)>.*?</c>', r'<c r="\1" s="\2"/>', p[i])
h1 = re.sub(r'<sheetData>.*</sheetData>', lambda _: '<sheetData>' + ''.join(p[i] for i in sorted(p) if i <= 11) + '</sheetData>', h1, flags=re.S)
usados = {int(x) for x in re.findall(r't="s"><v>(\d+)</v>', h1 + h2)}
si = re.findall(r'<si>.*?</si>', ss, re.S); orden = sorted(usados)
re_i = lambda x: re.sub(r't="s"><v>(\d+)</v>', lambda m: f't="s"><v>{orden.index(int(m[1]))}</v>', x)
f['xl/worksheets/sheet1.xml'], f['xl/worksheets/sheet2.xml'] = re_i(h1).encode(), re_i(h2).encode()
f['xl/sharedStrings.xml'] = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + ''.join(si[i] for i in orden) + '</sst>').encode()
wb = re.sub(r'<extLst>.*</extLst>', '', t('xl/workbook.xml'), flags=re.S)
f['xl/workbook.xml'] = wb.replace('<calcPr/>', '<calcPr fullCalcOnLoad="1"/>').replace('<definedNames/>', '').encode()
f['xl/_rels/workbook.xml.rels'] = re.sub(r'<Relationship [^>]*Target="metadata"[^>]*/>', '', t('xl/_rels/workbook.xml.rels')).encode()
f['[Content_Types].xml'] = re.sub(r'<Override [^>]*PartName="/xl/metadata"[^>]*/>', '', t('[Content_Types].xml')).encode()
f.pop('xl/metadata', None)
f['docProps/core.xml'] = b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>'
with zipfile.ZipFile('plantilla/plantilla-vacia.xlsx', 'w', zipfile.ZIP_DEFLATED) as o:
    for n, b in f.items(): o.writestr(zipfile.ZipInfo(n, (2030, 1, 1, 0, 0, 0)), b)
print('textos que quedan:', [re.sub('<.*?>', '', s) for s in (si[i] for i in orden)])
