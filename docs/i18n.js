'use strict';

/**
 * Interface translations. Document text and question content are never translated.
 * Spanish remains the canonical value for question difficulty in saved files.
 */
const FolioI18n = (() => {
  const preferenceKey = 'folio.interface.language';
  const english = {
    'Fijar barra de herramientas': 'Pin toolbar',
    'Aprovechar páginas': 'Use available page space',
    'Permite continuar las respuestas en la página siguiente.': 'Allow answers to continue on the next page.',
    'Encabezado': 'Header',
    'Encabezado de página': 'Page header',
    'Primera línea': 'First line',
    'Segunda línea (opcional)': 'Second line (optional)',
    'Alineación': 'Alignment',
    'Izquierda': 'Left',
    'Centrado': 'Center',
    'Derecha': 'Right',
    'Mostrar en': 'Show on',
    'Todas las páginas': 'All pages',
    'Solo la primera página': 'First page only',
    'Desde la segunda página': 'From the second page',
    'Línea separadora': 'Separator line',
    'Hasta 48 caracteres por línea. Visible en modo Páginas, vista previa e impresión.': 'Up to 48 characters per line. Shown in page view, preview and print.',
    'Quitar encabezado': 'Remove header',
    'Aplicar': 'Apply',
    'En el documento': 'In document',
    'Presencia en el documento': 'Document usage',
    'Solo las incluidas': 'Already included',
    'Solo las pendientes de añadir': 'Not yet added',
    'Del documento': 'Document default',
    'Interlineado de opciones': 'Answer line spacing',
    'Entre opciones (pt)': 'Between answers (pt)',
    'Desplazamiento (mm)': 'Horizontal offset (mm)',
    'Tamaño de preguntas (pt)': 'Question size (pt)',
    'Valores negativos hacia la izquierda y positivos hacia la derecha. Cero conserva la posición original.': 'Negative moves left, positive moves right. Zero keeps the original position.',
    'Nueva versión disponible': 'New version available',
    'Más tarde': 'Later',
    'Actualizar ahora': 'Update now',
    'Guardando y actualizando…': 'Saving and updating…',
    'No se pudo guardar. Exporta una copia antes de actualizar.': 'Save failed. Export a backup before updating.',
    'No se pudo activar la actualización. Vuelve a intentarlo.': 'Update could not be activated. Try again.',
    'Anclar': 'Pin',
    '＋ Añadir texto al final': '＋ Add text at end',
    'Exportar Word': 'Export Word',
    'Alinear tabla': 'Align table',
    'Centrada': 'Center',
    'Desplazar (mm)': 'Offset (mm)',
    'Documento Word exportado.': 'Word document exported.',
    'No se pudo exportar a Word: ': 'Could not export Word document: ',
    'Anclada': 'Pinned',
    'Respuestas ancladas en este examen': 'Pinned options in this exam',
    'Anclar mantiene la letra de esa opción al mezclar las respuestas.': 'Pin an option to keep its letter when answers are shuffled.',
    'Seleccionar resultados': 'Select results',
    'Desmarcar todo': 'Clear selection',
    'Seleccionadas': 'Selected',
    'Seleccionar pregunta': 'Select question',
    'Etiquetas separadas por comas': 'Comma-separated tags',
    'Añadir etiquetas': 'Add tags',
    'Etiquetas añadidas.': 'Tags added.',
    'Filtrar por temas y etiquetas': 'Filter by topics and tags',
    'Sin selección se incluyen todos los temas y etiquetas.': 'Leave unchecked to include all topics and tags.',
    'Coincidencia de etiquetas': 'Tag matching',
    'Cualquiera de las seleccionadas': 'Any selected tag',
    'Todas las seleccionadas': 'All selected tags',
    'Limpiar temas y etiquetas': 'Clear topics and tags',
    'Distribución': 'Distribution',
    'Aleatoria': 'Random',
    'Cantidad exacta por tema': 'Exact count per topic',
    'Cantidad exacta por etiqueta': 'Exact count per tag',
    'No hay suficientes preguntas distintas para este reparto.': 'Not enough distinct questions for this allocation.',
    'Cursiva distintiva': 'Distinctive italics',
    'Solicitar almacenamiento persistente': 'Request persistent storage',
    'Almacenamiento persistente concedido.': 'Persistent storage granted.',
    'No se concedió almacenamiento persistente. Exporta copias en JSON.': 'Persistent storage was not granted. Export JSON backups.',
    'No se pudo crear la copia local. Exporta el espacio completo en JSON.': 'Local backup failed. Export the entire workspace as JSON.',
    'Exportar CSV': 'Export CSV',
    'Exportar JSON': 'Export JSON',
    'Todas las etiquetas': 'All tags',
    'Sin etiquetas': 'Untagged',
    'Etiquetas opcionales': 'Optional tags',
    'Etiquetas': 'Tags',
    'Turismo, repaso, parcial 1': 'Tourism, revision, midterm 1',
    'Saltar al editor': 'Skip to editor',
    'Folio Web 1.0 · Documentos y exámenes': 'Folio Web 1.0 · Documents and exams',
    'Documento sin título': 'Untitled document',
    'Guardando…': 'Saving…',
    'Guardado en este navegador': 'Saved in this browser',
    'No se pudo guardar · exporta copia': 'Save failed · export a backup',
    '＋ Nuevo': '＋ New',
    'Guardar': 'Save',
    'Ver páginas': 'Page preview',
    'Imprimir / PDF': 'Print / PDF',
    'Folio Web funciona': 'Folio Web works',
    'sin cuentas ni servidores': 'without accounts or servers',
    '. Tus documentos y preguntas se guardan únicamente en este navegador.': '. Your documents and questions are stored only in this browser.',
    'Ocultar aviso': 'Dismiss notice',
    'ESPACIO DE TRABAJO': 'WORKSPACE',
    'Editor de documentos': 'Document editor',
    'Banco de preguntas': 'Question bank',
    'Crear examen': 'Create exam',
    'Mis documentos': 'My documents',
    'MIS DOCUMENTOS': 'MY DOCUMENTS',
    'Buscar documentos…': 'Search documents…',
    'Buscar documentos por nombre o nombre de archivo': 'Search documents by title or filename',
    'Atajo: Ctrl + Mayús + F': 'Shortcut: Ctrl + Shift + F',
    'Ordenar por': 'Sort by',
    'Ordenar mis documentos': 'Sort my documents',
    'Últimos utilizados': 'Recently opened',
    'Últimos modificados': 'Recently edited',
    'Nombre (A–Z)': 'Name (A–Z)',
    'Guardado privado': 'Private storage',
    'IndexedDB de este navegador; exporta copias periódicas.': 'Stored in this browser. Export regular backups.',
    'Exportar espacio completo (.json)': 'Export workspace (.json)',
    'Importar copia': 'Import backup',
    'Historial local': 'Local history',
    'Acerca de Folio Web': 'About Folio Web',
    'Inicio': 'Home',
    'Insertar': 'Insert',
    'Diseño de página': 'Page layout',
    'Archivo': 'File',
    'Deshacer': 'Undo',
    'Rehacer': 'Redo',
    'Historial': 'History',
    'Fuente': 'Font',
    'Tamaño de texto': 'Font size',
    'Negrita': 'Bold',
    'Cursiva': 'Italic',
    'Subrayado': 'Underline',
    'Tachado': 'Strikethrough',
    'Superíndice': 'Superscript',
    'Subíndice': 'Subscript',
    'Color de texto': 'Text colour',
    'Resaltar': 'Highlight',
    'Borrar formato': 'Clear formatting',
    'Alinear a la izquierda': 'Align left',
    'Centrar': 'Centre',
    'Alinear a la derecha': 'Align right',
    'Justificar': 'Justify',
    'Viñetas': 'Bullets',
    'Numeración': 'Numbering',
    'Crear subviñeta · Tab': 'Increase level · Tab',
    'Subir nivel · Mayús+Tab': 'Decrease level · Shift+Tab',
    'Aumentar nivel': 'Increase level',
    'Reducir nivel': 'Decrease level',
    'Viñeta': 'Bullet',
    'Estilo de viñeta': 'Bullet style',
    'Símbolo': 'Symbol',
    'Símbolo personalizado': 'Custom symbol',
    '• Punto': '• Disc',
    '◦ Círculo': '◦ Circle',
    '▪ Cuadrado': '▪ Square',
    '– Guion': '– Dash',
    '→ Flecha': '→ Arrow',
    '✓ Check': '✓ Check',
    '★ Estrella': '★ Star',
    '◆ Rombo': '◆ Diamond',
    '✎ Personalizada': '✎ Custom',
    'Listas y subniveles': 'Lists and levels',
    'Estilo de párrafo': 'Paragraph style',
    'Texto normal': 'Normal text',
    'Título 1': 'Heading 1',
    'Título 2': 'Heading 2',
    'Título 3': 'Heading 3',
    'Cita': 'Quote',
    'Estilos': 'Styles',
    '▦ Tabla': '▦ Table',
    '▧ Imagen': '▧ Image',
    '∑ Ecuación': '∑ Equation',
    '▤ Ver páginas': '▤ Page preview',
    '↵ Salto de página': '↵ Page break',
    '― Línea horizontal': '― Horizontal rule',
    '＋ Pregunta del banco': '＋ From question bank',
    'Insertar una ecuación matemática visual': 'Insert a visual maths equation',
    'Ver las páginas A4 antes de imprimir': 'Preview A4 pages before printing',
    'Elementos del documento': 'Document elements',
    'Papel': 'Paper',
    'Carta': 'Letter',
    'Orientación': 'Orientation',
    'Vertical': 'Portrait',
    'Horizontal': 'Landscape',
    'Márgenes': 'Margins',
    'Estrechos · 1,5 cm': 'Narrow · 1.5 cm',
    'Normales · 2,5 cm': 'Normal · 2.5 cm',
    'Amplios · 3,5 cm': 'Wide · 3.5 cm',
    'Interlineado': 'Line spacing',
    'Sencillo': 'Single',
    'Doble': 'Double',
    'Fuente base': 'Default font',
    'Tamaño base': 'Default size',
    'Monoespaciada': 'Monospace',
    'Numerar páginas': 'Page numbers',
    'Modo de vista': 'View mode',
    'Continua': 'Continuous',
    'Páginas': 'Pages',
    'Formato del número': 'Number format',
    'Arábigos · 1, 2, 3': 'Arabic · 1, 2, 3',
    'Romanos · I, II, III': 'Roman · I, II, III',
    'Romanos · i, ii, iii': 'Roman · i, ii, iii',
    'Letras · A, B, C': 'Letters · A, B, C',
    'Letras · a, b, c': 'Letters · a, b, c',
    'Importar documento': 'Import document',
    'Guardar archivo como…': 'Save file as…',
    'Duplicar documento': 'Duplicate document',
    'Cambiar nombre': 'Rename',
    'Eliminar documento': 'Delete document',
    'Exportar LaTeX (.zip)': 'Export LaTeX (.zip)',
    'Gestionar archivo': 'Manage document',
    '0 palabras': '0 words',
    'Vista continua · A4': 'Continuous view · A4',
    'Vista continua · Carta': 'Continuous view · Letter',
    'IndexedDB local': 'Local IndexedDB',
    'Contenido del documento': 'Document content',
    'RECURSOS DOCENTES': 'TEACHING RESOURCES',
    'Organiza, reutiliza y combina preguntas para tus exámenes.': 'Organise, reuse and combine questions for your exams.',
    '＋ Nueva pregunta': '＋ New question',
    'Preguntas': 'Questions',
    'Temas': 'Topics',
    'Dificultad alta': 'Hard questions',
    'Buscar en el banco…': 'Search question bank…',
    'Buscar preguntas': 'Search questions',
    'Todos los temas': 'All topics',
    'Todas las dificultades': 'All difficulties',
    'Fácil': 'Easy',
    'Media': 'Medium',
    'Difícil': 'Hard',
    'Importar banco': 'Import bank',
    'Exportar': 'Export',
    'DISEÑO DE EVALUACIONES': 'ASSESSMENT DESIGN',
    'Genera una selección del banco y termina de editarla como un documento normal.': 'Choose questions from your bank, then edit the exam like any other document.',
    '1. Datos del examen': '1. Exam details',
    'Título': 'Title',
    'Subtítulo / asignatura': 'Subtitle / subject',
    'Economía · Convocatoria ordinaria': 'Economics · Regular exam',
    'Instrucciones': 'Instructions',
    'Seleccione una única respuesta correcta por pregunta.': 'Choose one correct answer per question.',
    'Incluir nombre y fecha del estudiante': 'Include student name and date',
    '2. Selección de preguntas': '2. Select questions',
    'Número de preguntas': 'Number of questions',
    'Dificultad': 'Difficulty',
    'Todas': 'All',
    'Distribución por tema': 'Distribution by topic',
    'Aleatoria (todos los temas)': 'Random (all topics)',
    'Por porcentajes': 'By percentage',
    '4. Formato de las preguntas': '4. Question formatting',
    'Enunciados en negrita': 'Bold question text',
    'Entre enunciado y opciones (pt)': 'Between question and options (pt)',
    'Entre preguntas (pt)': 'Between questions (pt)',
    '3. Variantes y soluciones': '3. Variants and answers',
    'Mezclar preguntas': 'Shuffle questions',
    'Mezclar respuestas': 'Shuffle answers',
    'Generar solucionario como documento separado': 'Create answer key as a separate document',
    'Resumen del examen': 'Exam summary',
    '0 preguntas disponibles.': '0 available questions.',
    'Generar y abrir en el editor': 'Generate and open in editor',
    'La respuesta correcta se conserva al mezclar las opciones. Si después editas las respuestas o cambias su orden, revisa el solucionario.': 'Correct answers are preserved during shuffling. Review the answer key if you later edit or reorder options.',
    'Editor visual de ecuaciones': 'Equation editor',
    'Elige una estructura y cambia sus valores. Puedes combinar fracciones, raíces, potencias, sumatorios y símbolos.': 'Pick a structure and edit its values. Combine fractions, roots, powers, sums and symbols.',
    'Fracción': 'Fraction',
    'Raíz': 'Square root',
    'Potencia': 'Power',
    'Sumatorio': 'Sum',
    'Integral': 'Integral',
    'Símbolos': 'Symbols',
    'Expresión matemática (sintaxis guiada)': 'Maths expression (guided syntax)',
    'Vista previa de la ecuación': 'Equation preview',
    'Cancelar': 'Cancel',
    'Insertar ecuación': 'Insert equation',
    'Vista paginada · A4 / Carta': 'Page preview · A4 / Letter',
    'Vista de lectura: el texto se edita en el documento original.': 'Read-only preview. Edit text in the original document.',
    'Preparando páginas…': 'Preparing pages…',
    'Imprimir / Guardar como PDF': 'Print / Save as PDF',
    'Nueva pregunta': 'New question',
    'Editar pregunta': 'Edit question',
    'Enunciado': 'Question',
    'Tema': 'Topic',
    'Microeconomía': 'Microeconomics',
    'Marca la correcta': 'Choose the correct answer',
    'Respuestas': 'Answers',
    '＋ Añadir respuesta': '＋ Add answer',
    'Explicación (opcional)': 'Explanation (optional)',
    'Guardar pregunta': 'Save question',
    'Vista previa del PDF': 'PDF preview',
    '↓ Descargar PDF': '↓ Download PDF',
    'Insertar pregunta': 'Insert question',
    'Historial de recuperación': 'Recovery history',
    'Copias automáticas de documentos y preguntas.': 'Automatic backups of documents and questions.',
    '＋ Crear punto de recuperación': '＋ Create recovery point',
    'Las copias se guardan únicamente en este navegador. Exporta un JSON para tener una copia independiente; borrar los datos del sitio elimina las copias locales.': 'Backups are stored in this browser only. Export a JSON file for a separate copy; clearing site data also deletes local backups.',
    'Revisar preguntas importadas': 'Review imported questions',
    'Tema para asignación masiva': 'Topic for bulk assignment',
    'Dificultad para asignación masiva': 'Difficulty for bulk assignment',
    'Aplicar tema y dificultad a todas': 'Apply topic and difficulty to all',
    'También puedes asignar un tema y una dificultad diferentes a cada pregunta. Los cambios se conservan al navegar entre páginas. La asignación masiva sustituye los valores individuales.': 'You can assign a different topic and difficulty to each question. Changes are kept when switching pages. Bulk assignment replaces individual values.',
    '← Anteriores': '← Previous',
    'Siguientes →': 'Next →',
    'Importar confirmadas': 'Import selected',
    'Cerrar': 'Close',
    'Respuesta': 'Answer',
    'Marcar respuesta correcta': 'Mark correct answer',
    'Eliminar respuesta': 'Remove answer',
    'Sin fecha': 'No date',
    'Hoy': 'Today',
    'Ayer': 'Yesterday',
    'No se encontraron documentos. Prueba con otro nombre.': 'No documents found. Try another name.',
    'Todavía no hay documentos.': 'No documents yet.',
    'No hay coincidencias': 'No matches',
    'Tu banco está vacío': 'Your question bank is empty',
    'Prueba otros filtros.': 'Try different filters.',
    'Añade tu primera pregunta para empezar a crear exámenes.': 'Add your first question to start creating exams.',
    '← Anterior': '← Previous',
    'Siguiente →': 'Next →',
    'Editar': 'Edit',
    'Eliminar': 'Delete',
    'Eliminar pregunta': 'Delete question',
    '¿Eliminar esta pregunta del banco?': 'Delete this question from the bank?',
    'Mostrar más': 'Show more',
    'No se pudo exportar LaTeX: ': 'Could not export LaTeX: ',
    'Error al guardar: ': 'Save error: ',
    'Analizando…': 'Analysing…',
    'Importado': 'Imported',
    'Restaurar': 'Restore',
    'Manual': 'Manual',
    'Automática': 'Automatic',
    'Antes de restaurar': 'Before restore',
    'Cargando copias locales…': 'Loading local backups…',
    'Todavía no hay copias. Puedes crear una ahora.': 'No backups yet. You can create one now.',
    'Punto de recuperación creado.': 'Recovery point created.',
    'Copia restaurada.': 'Backup restored.',
    '100 % local · IndexedDB': '100% local · IndexedDB',
    '¿Eliminar este documento?': 'Delete this document?',
    'Documento eliminado.': 'Document deleted.',
    'Sitúa el cursor dentro del texto de la lista.': 'Place the cursor inside the list.',
    'Selecciona una viñeta antes de cambiar el nivel.': 'Select a bullet before changing its level.',
    'Expresión no admitida: usa los botones de estructura y símbolos habituales.': 'Unsupported expression. Use the provided structures and symbols.',
    'Expresión matemática no admitida.': 'Unsupported maths expression.',
    'Número de filas (1–30)': 'Number of rows (1–30)',
    'Número de columnas (1–10)': 'Number of columns (1–10)',
    'Usa una imagen PNG o JPEG de hasta 3 MB.': 'Use a PNG or JPEG image up to 3 MB.',
    'Se necesitan al menos dos respuestas.': 'At least two answers are required.',
    'Máximo 10 respuestas.': 'Maximum 10 answers.',
    'Completa todos los campos y marca una respuesta correcta.': 'Complete all fields and select the correct answer.',
    'Las respuestas no pueden estar duplicadas.': 'Duplicate answers are not allowed.',
    'Pregunta guardada.': 'Question saved.',
    '＋ Añadir al documento': '＋ Add to document',
    '＋ Añadir con respuestas mezcladas': '＋ Add with shuffled answers',
    'Aleatorizar preguntas y respuestas': 'Shuffle questions and answers',
    'Espaciado de párrafo': 'Paragraph spacing',
    'Espaciado': 'Spacing',
    'Selección o párrafo actual': 'Selection or current paragraph',
    'Todo el documento': 'Entire document',
    'Anterior (pt)': 'Before (pt)',
    'Posterior (pt)': 'After (pt)',
    'Varios': 'Mixed',
    'Deja un campo vacío para conservar su valor. Escribe 0 para quitar el espacio.': 'Leave a field empty to keep its value. Enter 0 to remove spacing.',
    'Restablecer espaciado': 'Reset spacing',
    'No hay párrafos en el ámbito elegido.': 'No paragraphs in this scope.',
    'Aplicar a': 'Apply to',
    'Todas las preguntas': 'All questions',
    'Aplicar formato': 'Apply formatting',
    'Abre el examen para editar sus preguntas.': 'Open the exam to edit its questions.',
    'Si eliges todas, las nuevas preguntas de este documento usarán el mismo formato.': 'Choosing all also sets the format for new questions in this document.',
    'Hay preguntas incompletas que se conservarán sin cambios.': 'Incomplete questions will remain unchanged.',
    'Formato de preguntas': 'Question formatting',
    'Estos ajustes se aplicarán a todas las preguntas del documento.': 'These settings will be applied to every question in the document.',
    'Aplicar al documento': 'Apply to document',
    'No se pudo interpretar el formato de las preguntas del documento.': 'The document question format could not be read.',
    'No se encontraron preguntas con formato editable en este documento.': 'No editable questions were found in this document.',
    'Formato de preguntas aplicado al documento.': 'Question formatting applied to the document.',
    'Revisa las preguntas y el solucionario. No se ha modificado el examen.': 'Check the questions and answer key. The exam has not been changed.',
    'No se encontraron preguntas del examen para aleatorizar.': 'No exam questions were found to shuffle.',
    'Preguntas y respuestas aleatorizadas.': 'Questions and answers shuffled.',
    'Pregunta añadida al documento y al solucionario.': 'Question added to the document and answer key.',
    'Aún no hay preguntas en el banco.': 'There are no questions in the bank yet.',
    'No hay temas disponibles.': 'No topics available.',
    'Total de preguntas': 'Total questions',
    'Solucionario': 'Answer key',
    'Sí': 'Yes',
    'No': 'No',
    'Examen generado. Si cambias el orden o las respuestas manualmente, revisa el solucionario.': 'Exam created. Review the answer key if you manually reorder questions or answers.',
    'Examen tipo test': 'Multiple-choice exam',
    'Nombre y apellidos:': 'Full name:',
    'Fecha:': 'Date:',
    'Cerrar pestaña (el documento queda guardado en el espacio de trabajo)': 'Close tab (the document stays in your workspace)',
    'Nombre de archivo (.folio)': 'Filename (.folio)',
    'Documento superior a 15 MB.': 'Document exceeds 15 MB.',
    'Documento .folio no válido': 'Invalid .folio document',
    'Formato no compatible: importa .folio, .html o .txt': 'Unsupported format: import .folio, .html or .txt',
    'Archivo de copia inválido.': 'Invalid backup file.',
    '¿Reemplazar los documentos y preguntas actuales con esta copia?': 'Replace current documents and questions with this backup?',
    'Respuesta no identificada: selecciona una opción.': 'Answer not identified: select an option.',
    'Incluir esta pregunta': 'Include this question',
    'Respuesta confirmada manualmente': 'Answer confirmed manually',
    'Indica un tema para la asignación masiva.': 'Enter a topic for bulk assignment.',
    'Dificultad no válida.': 'Invalid difficulty.',
    'El archivo supera 32 MB.': 'File exceeds 32 MB.',
    'Formato JSON de Folio no válido.': 'Invalid Folio JSON format.',
    'Operación de recuperación no admitida': 'Unsupported recovery action',
    'No se ha confirmado el guardado en IndexedDB. Exporta una copia.': 'The workspace could not be saved to IndexedDB. Export a backup.',
    'No se pudo exportar LaTeX: ': 'Could not export LaTeX: ',
    'No se pudo crear la vista paginada: ': 'Could not generate page preview: ',
    'No se encontraron preguntas con opciones reconocibles. ': 'No questions with recognisable answers were found. ',
    'No se encontraron preguntas con opciones reconocibles.': 'No questions with recognisable answers were found.',
    'Error al guardar: ': 'Save error: ',
    'Almacenamiento IndexedDB no disponible: ': 'IndexedDB storage unavailable: ',
    'Sin fecha': 'No date',
    'No se pudo iniciar': 'Could not start',
    'No se ha encontrado una respuesta marcada inequívocamente. Revisión necesaria.': 'No unambiguous answer was marked. Review required.',
    'Marcas contradictorias: confirma manualmente': 'Conflicting markings: confirm manually',
    'Negrita distintiva': 'Distinctive bold formatting',
    'Color distintivo': 'Distinctive colour',
    'Resaltado': 'Highlight',
    'Símbolo de respuesta correcta': 'Correct-answer symbol',
    'Marca gráfica': 'Visual marking',
    'Subrayado distintivo': 'Distinctive underline',
    'Clave explícita del documento': 'Explicit answer key in document',

  };

  const dynamicTranslations = [
    [/^(\d+) preguntas disponibles con los filtros actuales\.$/,
      ([, count]) => `${count} questions available with the current filters.`],
    [/^Revisa el tema y la dificultad de la pregunta (\d+)\.$/,
      ([, count]) => `Review the topic and difficulty of question ${count}.`],
    [/^Porcentaje de (.+)$/, ([, topic]) => `Percentage for ${topic}`],
    [/^Tema de la pregunta (\d+)$/, ([, count]) => `Topic for question ${count}`],
    [/^Dificultad de la pregunta (\d+)$/, ([, count]) => `Difficulty for question ${count}`],
    [/^Hay (\d+) preguntas disponibles; necesitas (\d+)\.$/,
      ([, count, required]) => `${count} questions available; ${required} required.`],
    [/^Indica entre 1 y 500 preguntas\.$/, () => 'Choose between 1 and 500 questions.'],
    [/^Los porcentajes deben sumar 100 %\. Suma actual: (\d+) %\.$/,
      ([, total]) => `Percentages must add up to 100%. Current total: ${total}%.`],
    [/^(.+): necesitas (\d+) preguntas y hay (\d+)\.$/,
      ([, topic, required, available]) => `${topic}: ${required} required, ${available} available.`],
    [/^(.+) preguntas detectadas$/, ([, count]) => `${count} questions found`],
    [/^(\d+) palabras$/, ([, count]) => `${count} words`],
    [/^(\d+) respuestas$/, ([, count]) => `${count} answers`],
    [/^(\d+) preguntas disponibles\.$/, ([, count]) => `${count} available questions.`],
    [/^(\d+) páginas? en vista paginada$/, ([, count]) => `${count} ${count === '1' ? 'page' : 'pages'} in page preview`],
    [/^Mostrar más \((\d+) restantes\)$/, ([, count]) => `Show more (${count} remaining)`],
    [/^(\d+) copias en IndexedDB de este navegador · se conservan hasta 24$/, ([, count]) => `${count} backups in this browser · up to 24 kept`],
    [/^(\d+) preguntas detectadas · (\d+) con respuesta propuesta · (\d+) pendientes\.(.*)$/,
      ([, found, selected, missing, warning]) => `${found} questions found · ${selected} suggested answers · ${missing} to review.${warning}`],
    [/^(\d+) preguntas importadas · (\d+) omitidas\.$/, ([, count, omitted]) => `${count} imported questions · ${omitted} skipped.`],
    [/^Preguntas (\d+)[–-](\d+)$/, ([, first, last]) => `Questions ${first}–${last}`],
    [/^(\d+)[–-](\d+) de (\d+)$/, ([, first, last, total]) => `${first}–${last} of ${total}`],
    [/^(\d+) páginas? · (A4|Carta) · (horizontal|vertical)$/, ([, count, paper, orientation]) => `${count} ${count === '1' ? 'page' : 'pages'} · ${paper === 'Carta' ? 'Letter' : paper} · ${orientation === 'horizontal' ? 'landscape' : 'portrait'}`],
    [/^Hoy · (.+)$/, ([, time]) => `Today · ${time}`],
    [/^Ayer · (.+)$/, ([, time]) => `Yesterday · ${time}`],
    [/^Usado: (.+)$/, ([, date]) => `Opened: ${date}`],
    [/^Modificado: (.+)$/, ([, date]) => `Edited: ${date}`],
    [/^Tema y dificultad aplicados a (\d+) preguntas\. Puedes personalizarlos individualmente\.$/,
      ([, count]) => `Topic and difficulty applied to ${count} questions. You can customise each one.`]
  ];

  const nodeHistory = new WeakMap();
  const attributeHistory = new WeakMap();
  const attributes = ['placeholder', 'title', 'aria-label'];
  const ignored = '#editor, #pagesContent, #printPages, #pdfContent, .question-main h3, .qanswers, .docitem-name, .docitem-meta, .import-item .questiontext, .import-item .import-option, .import-question-text, .import-option-text, #topicFilter option:not(:first-child), #topicList option, [data-no-translate], [contenteditable], script, style, svg, pre, code';

  function savedLanguage() {
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved === 'es' || saved === 'en') return saved;
    } catch { /* Private browsing may disable localStorage. */ }
    return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
  }

  let language = savedLanguage();

  function translate(source) {
    if (language !== 'en') return source;
    if (Object.hasOwn(english, source)) return english[source];
    for (const [key, value] of Object.entries(english)) {
      if (key.endsWith(': ') && source.startsWith(key)) return value + source.slice(key.length);
    }
    for (const [pattern, convert] of dynamicTranslations) {
      const match = source.match(pattern);
      if (match) return convert(match);
    }
    return source;
  }

  function excluded(element) {
    return element?.closest(ignored);
  }

  function translateText(node) {
    if (!node.parentElement || excluded(node.parentElement)) return;
    const current = node.nodeValue;
    if (!current?.trim()) return;
    const previous = nodeHistory.get(node);
    const source = previous && previous.output === current ? previous.source : current;
    const trimmed = source.trim();
    const translated = translate(trimmed);
    const output = source.replace(trimmed, translated);
    nodeHistory.set(node, { source, output });
    if (current !== output) node.nodeValue = output;
  }

  function translateAttributes(element) {
    if (excluded(element)) return;
    let record = attributeHistory.get(element);
    if (!record) { record = new Map(); attributeHistory.set(element, record); }
    for (const name of attributes) {
      const current = element.getAttribute(name);
      if (!current) continue;
      const prior = record.get(name);
      const source = prior?.output === current ? prior.source : current;
      const output = translate(source);
      record.set(name, { source, output });
      if (output !== current) element.setAttribute(name, output);
    }
  }

  function apply(root = document.body) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE && excluded(root)) return;
    if (root.nodeType === Node.ELEMENT_NODE) translateAttributes(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.nodeType === Node.TEXT_NODE) translateText(walker.currentNode);
      else translateAttributes(walker.currentNode);
    }
  }

  function setLanguage(nextLanguage) {
    if (nextLanguage !== 'es' && nextLanguage !== 'en') return;
    language = nextLanguage;
    try { localStorage.setItem(preferenceKey, language); } catch { /* Optional. */ }
    document.documentElement.lang = language;
    const editor = document.getElementById('editor');
    if (editor) editor.lang = language;
    document.title = 'Folio Web ' + (typeof FOLIO_RELEASE === 'string' ? FOLIO_RELEASE : '') + (language === 'en' ? ' · Documents and exams' : ' · Documentos y exámenes');
    const switcher = document.getElementById('languageSwitch');
    if (switcher) switcher.value = language;
    apply();
    document.dispatchEvent(new CustomEvent('folio:languagechange', { detail: { language } }));
  }

  function initialise() {
    const switcher = document.getElementById('languageSwitch');
    if (switcher) {
      switcher.value = language;
      switcher.addEventListener('change', () => setLanguage(switcher.value));
    }
    document.documentElement.lang = language;
    const editor = document.getElementById('editor');
    if (editor) editor.lang = language;
    document.title = 'Folio Web ' + (typeof FOLIO_RELEASE === 'string' ? FOLIO_RELEASE : '') + (language === 'en' ? ' · Documents and exams' : ' · Documentos y exámenes');
    apply();
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') translateText(record.target);
        else for (const node of record.addedNodes) apply(node);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  return { t: translate, apply, initialise, setLanguage, get language() { return language; } };
})();

if (typeof module !== 'undefined') module.exports = FolioI18n;
if (typeof document !== 'undefined') FolioI18n.initialise();
