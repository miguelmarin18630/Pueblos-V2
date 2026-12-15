import pymupdf
import sys

entrada = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\Migue\AppData\Local\Temp\opencode\guia-raw.pdf"
salida = sys.argv[2] if len(sys.argv) > 2 else r"C:\Proyectos\Pueblos\01_WEB_ACTUAL\Pueblos\docs\guia-pueblos.pdf"

doc = pymupdf.open(entrada)

# Convertir portada (página 0) a JPEG
page = doc[0]
pix = page.get_pixmap(dpi=150)
pix.save(r"C:\Users\Migue\AppData\Local\Temp\opencode\portada.jpg", "jpeg", jpg_quality=82)

# Reemplazar la primera imagen de la portada
images = page.get_images()
if images:
    xref = images[0][0]
    page.replace_image(xref, filename=r"C:\Users\Migue\AppData\Local\Temp\opencode\portada.jpg")

# Guardar optimizado
doc.save(salida, deflate=True, garbage=2, clean=1)
doc.close()
print(f"PDF optimizado guardado en: {salida}")
