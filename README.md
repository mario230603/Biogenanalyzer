# BioGenAnalyzer

**Plataforma web para el análisis de variantes genéticas, consulta de información genómica y proteica, y clasificación experimental de indicadores relacionados con la diabetes.**

## Descripción del proyecto

BioGenAnalyzer es una aplicación web desarrollada como proyecto académico del programa de formación en Análisis y Desarrollo de Software (ADSO). Su propósito es integrar herramientas bioinformáticas y técnicas de aprendizaje automático en una plataforma que facilite la consulta, exploración y análisis de información biológica.

La aplicación cuenta con tres módulos principales:

1. **Análisis de Variantes Genéticas:** compara una secuencia de referencia con una secuencia experimental para identificar diferencias nucleotídicas y explorar sus posibles consecuencias a nivel de proteínas.
2. **Predicción de Riesgo de Diabetes:** utiliza un modelo de aprendizaje automático para clasificar registros a partir de variables demográficas, antecedentes de salud y hábitos.
3. **Consulta y Análisis Genómico y Proteico:** permite consultar genes, secuencias, información genómica y anotaciones funcionales mediante recursos públicos de NCBI y UniProtKB.

Los módulos están integrados en una misma aplicación y requieren autenticación para acceder a sus funcionalidades.

## Funcionalidades principales

### 1. Análisis de Variantes Genéticas

Este módulo permite comparar dos secuencias biológicas:

- Secuencia de referencia.
- Secuencia experimental.

Entre sus funcionalidades se encuentran:

- Identificación de sustituciones, inserciones y deleciones.
- Alineamiento y comparación de secuencias.
- Cálculo del porcentaje de identidad entre las secuencias.
- Análisis básico y avanzado.
- Identificación y selección de la región codificante (CDS).
- Traducción de secuencias codificantes a aminoácidos.
- Exploración de posibles consecuencias moleculares, como variantes sinónimas, cambios de aminoácidos, aparición o pérdida de codones STOP y alteraciones del marco de lectura.
- Visualización de las secuencias y los resultados del análisis.

El usuario puede introducir manualmente una secuencia de referencia o transferirla desde el módulo de consulta genómica y proteica.

**Importante:** este módulo realiza un análisis comparativo de secuencias. No determina la patogenicidad, el diagnóstico ni la relevancia clínica de las variantes identificadas.

### 2. Predicción de Riesgo de Diabetes

Este módulo utiliza un modelo de aprendizaje automático desarrollado con Scikit-learn para clasificar registros a partir de 21 variables de entrada.

Características principales:

- Recepción de 21 variables relacionadas con características demográficas, antecedentes de salud y hábitos.
- Validación de los valores ingresados.
- Cálculo de probabilidades de pertenencia a las clases del modelo.
- Uso de dos umbrales de clasificación.
- Presentación del resultado y de las advertencias sobre las limitaciones del modelo.

**Modelo utilizado**

| Característica | Descripción |
|---|---|
| Algoritmo | `HistGradientBoostingClassifier` |
| Biblioteca | Scikit-learn |
| Nombre | BioGenAnalyzer Diabetes Model |
| Versión | 1.0.0 |
| Variables de entrada | 21 |
| Umbral principal | 0.71 |
| Umbral alternativo | 0.65 |

**Conjunto de datos**

El modelo fue desarrollado utilizando el conjunto de datos *CDC Diabetes Health Indicators*, disponible en UCI Machine Learning Repository.

| Conjunto | Registros |
|---|---:|
| Entrenamiento | 202.943 |
| Prueba | 50.737 |
| Total | 253.680 |

**Limitaciones:** se trata de una herramienta académica y experimental. La clase positiva agrupa registros de prediabetes y diabetes reportadas en el conjunto de datos. La información procede de encuestas realizadas en Estados Unidos en 2015 y el modelo no ha sido validado específicamente en la población colombiana. Las probabilidades generadas corresponden a la clasificación del modelo y no representan un riesgo clínico individual ni constituyen un diagnóstico médico.

### 3. Consulta y Análisis Genómico y Proteico

Este módulo integra recursos públicos de NCBI y UniProtKB para consultar y explorar información biológica.

Sus funcionalidades incluyen:

- Búsqueda de genes mediante identificador, símbolo o nombre.
- Consulta de información de organismos como *Homo sapiens*, *Mus musculus*, *Rattus norvegicus*, *Drosophila melanogaster* y *Saccharomyces cerevisiae*.
- Visualización de ubicación cromosómica, coordenadas, orientación y estructura génica.
- Consulta de transcritos RefSeq.
- Recuperación y visualización de secuencias de mRNA.
- Consulta de secuencias de proteínas.
- Exploración de anotaciones funcionales de UniProtKB.
- Consulta de dominios, regiones, sitios activos y otras características proteicas disponibles.
- Exploración de términos Gene Ontology (GO).
- Acceso a recursos externos de estructuras tridimensionales, como AlphaFold DB y RCSB PDB.
- Copia y descarga de secuencias en formato FASTA.

**Integración con el módulo de variantes**

El usuario puede consultar un gen, seleccionar un transcrito mRNA y utilizar la funcionalidad de transferencia al analizador de variantes. Esta operación permite enviar la secuencia de referencia y las coordenadas de la región codificante (CDS) al módulo de análisis, facilitando la comparación con una secuencia experimental.

## Tecnologías utilizadas

### Frontend

- React 19.
- JavaScript.
- Vite.
- React Router DOM.
- React Bootstrap.
- Bootstrap 5.
- CSS.

### Backend

- Python.
- FastAPI.
- Uvicorn.
- SQLAlchemy.
- PyMySQL.
- Pydantic.
- PyJWT.
- pwdlib.
- Argon2.
- Biopython.
- Scikit-learn.
- Pandas.
- NumPy.
- Requests.

### Base de datos

- MySQL/MariaDB mediante XAMPP.
- phpMyAdmin para la administración de la base de datos.

### Fuentes de información biológica

- NCBI.
- UniProtKB.
- AlphaFold Protein Structure Database.
- RCSB Protein Data Bank.

## Arquitectura del proyecto

BioGenAnalyzer utiliza una arquitectura cliente-servidor compuesta por los siguientes elementos:

- **Frontend:** desarrollado con React y Vite. Presenta la interfaz gráfica y permite la interacción del usuario.
- **Backend:** desarrollado con FastAPI. Procesa las solicitudes, ejecuta la lógica de los módulos y se comunica con la base de datos y los servicios externos.
- **Base de datos:** MySQL/MariaDB. Almacena la información de los usuarios y los datos necesarios para la autenticación.
- **Servicios externos:** proporcionan información genómica, proteica y anotaciones biológicas.

La comunicación entre el frontend y el backend se realiza mediante solicitudes HTTP a una API desarrollada con FastAPI. El backend también realiza consultas a servicios externos cuando las funcionalidades lo requieren.

## Estructura del proyecto

La organización general del proyecto es la siguiente. Algunos archivos y subdirectorios pueden variar según la versión entregada:

```text
BioGenAnalyzer/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── db/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── main.py
│   │
│   ├── data/
│   ├── models/
│   │   ├── diabetes_model.joblib
│   │   └── diabetes_metadata.json
│   ├── requirements.txt
│   └── .env.example
│
├── database/
│   ├── biogenanalyzer.sql
│   └── README.md
│
├── docs/
│   ├── Manual_de_Usuario.pdf
│   └── Documentacion_Tecnica.pdf
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── App.jsx
│   │   └── main.jsx
│   │
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
│
└── README.md
```

Los archivos `.env.example` son plantillas de configuración. Los archivos `.env` reales contienen valores propios del entorno local y no deben publicarse ni incluirse en el paquete de entrega.

## Requisitos previos

Antes de ejecutar el proyecto, se requiere disponer de:

- Windows o un sistema operativo compatible con las herramientas utilizadas.
- Python compatible con las dependencias del archivo `backend/requirements.txt`.
- Node.js y npm compatibles con la versión de Vite utilizada.
- XAMPP con MySQL/MariaDB.
- Un navegador web actualizado.
- Conexión a Internet para realizar consultas a NCBI y UniProtKB.

## Instalación y configuración

### 1. Obtener el proyecto

Si se dispone de la URL del repositorio, clonar el proyecto:

```bash
git clone URL_DEL_REPOSITORIO
```

Ingresar a la carpeta:

```bash
cd BioGenAnalyzer
```

Si el proyecto se entrega como archivo ZIP, extraerlo y abrir una terminal en la carpeta raíz.

### 2. Configurar la base de datos

1. Abrir el panel de control de XAMPP.
2. Iniciar MySQL. Iniciar Apache si se va a utilizar phpMyAdmin desde el navegador.
3. Abrir phpMyAdmin:

```text
http://localhost/phpmyadmin
```

4. Crear una base de datos llamada `biogenanalyzer`.
5. Seleccionar la base de datos creada.
6. Entrar en la pestaña **Importar**.
7. Seleccionar el archivo `database/biogenanalyzer.sql`.
8. Ejecutar la importación.

El archivo SQL contiene la estructura de la tabla `users`, utilizada para la autenticación de usuarios. La tabla se importa sin registros de usuarios personales.

La estructura de la tabla es:

| Campo | Tipo | Restricción |
|---|---|---|
| id | INT(11) | Clave primaria, autoincremental |
| nombre | VARCHAR(100) | No nulo |
| apellido | VARCHAR(100) | No nulo |
| correo | VARCHAR(100) | No nulo, único |
| password | VARCHAR(255) | No nulo |

La base de datos utiliza el motor InnoDB y el cotejamiento `utf8mb4_unicode_ci`.

Para más información sobre la estructura e importación, consultar `database/README.md`.

### 3. Configurar el backend

Abrir una terminal de PowerShell desde la raíz del proyecto:

```powershell
cd backend
```

Crear el entorno virtual:

```powershell
py -m venv .venv
```

Activarlo:

```powershell
.\.venv\Scripts\Activate.ps1
```

Instalar las dependencias:

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Crear una copia del archivo `.env.example` y nombrarla `.env`. El archivo `.env` debe quedar dentro de la carpeta `backend`.

Configurar sus variables de entorno:

```env
DB_USER=root
DB_PASSWORD=
DB_HOST=127.0.0.1
DB_PORT=3308
DB_NAME=biogenanalyzer

JWT_SECRET_KEY=REEMPLAZAR_POR_UNA_CLAVE_SECRETA_SEGURA
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30

NCBI_TOOL=BioGenAnalyzer
NCBI_EMAIL=CORREO_DE_CONTACTO
NCBI_API_KEY=
```

**Importante:**

- Ajustar el usuario, contraseña y puerto de la base de datos según la configuración local de XAMPP.
- Si MySQL/MariaDB utiliza otro puerto, actualizar `DB_PORT`.
- Reemplazar `JWT_SECRET_KEY` por una clave secreta propia, larga y aleatoria.
- Configurar `NCBI_EMAIL` con un correo de contacto válido.
- `NCBI_API_KEY` es opcional.
- No compartir ni subir el archivo `.env` al repositorio.

Verificar que los archivos del modelo de diabetes estén disponibles en `backend/models/`:

```text
diabetes_model.joblib
diabetes_metadata.json
```

Estos archivos son necesarios para cargar el modelo de clasificación.

Ejecutar el backend desde la carpeta `backend`:

```powershell
uvicorn app.main:app --reload
```

El servidor estará disponible en:

```text
http://127.0.0.1:8000
```

La documentación interactiva de FastAPI estará disponible en:

```text
http://127.0.0.1:8000/docs
```

### 4. Configurar el frontend

Abrir una segunda terminal de PowerShell desde la raíz del proyecto:

```powershell
cd frontend
```

Instalar las dependencias:

```powershell
npm install
```

Crear una copia del archivo `.env.example` y nombrarla `.env`, dentro de la carpeta `frontend`.

Configurar la dirección del backend:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Iniciar el servidor de desarrollo:

```powershell
npm run dev
```

Vite mostrará la dirección local para acceder a la aplicación. Habitualmente será:

```text
http://localhost:5173
```

Mantener abiertas las terminales del backend y del frontend mientras se utiliza la aplicación.

## Autenticación y seguridad

BioGenAnalyzer incorpora un sistema de autenticación de usuarios que incluye:

- Registro de usuarios.
- Inicio de sesión.
- Almacenamiento de contraseñas mediante funciones de hash.
- Generación y validación de tokens JWT.
- Protección de rutas y funcionalidades que requieren autenticación.
- Verificación de la identidad del usuario mediante el endpoint `/auth/me`.

El token de acceso se gestiona en el frontend durante la sesión.

Las claves secretas y credenciales deben mantenerse en archivos de entorno que no se publiquen en el repositorio. Las contraseñas no deben almacenarse en texto plano.

## Endpoints principales

La aplicación dispone de endpoints para autenticación, análisis de variantes, clasificación de indicadores relacionados con diabetes y consultas genómicas y proteicas.

Entre las rutas utilizadas se encuentran las siguientes:

| Método | Endpoint | Función |
|---|---|---|
| POST | `/auth/register` | Registro de usuarios |
| POST | `/auth/login` | Inicio de sesión |
| GET | `/auth/me` | Consulta del usuario autenticado |
| POST | `/ncbi/genes` | Búsqueda de genes |
| GET | `/ncbi/genes/{geneId}/detalle` | Consulta de información genómica |
| GET | `/ncbi/genes/{geneId}/proteinas/secuencias` | Consulta de secuencias proteicas |
| GET | `/ncbi/genes/{geneId}/proteinas/anotaciones` | Consulta de anotaciones proteicas |
| GET | `/ncbi/transcritos/{accesion}/secuencia` | Recuperación de secuencia mRNA |
| GET | `/ncbi/transcritos/{accesion}/cds` | Consulta de región codificante |
| POST | `/api/diabetes/predict` | Clasificación mediante el modelo de diabetes |
| POST | `/api/variantes/analizar` | Análisis de variantes genéticas |

La documentación interactiva de FastAPI, disponible en `/docs`, permite consultar los endpoints registrados, sus parámetros, esquemas de datos y métodos HTTP.

## Flujo de uso recomendado

1. Registrarse e iniciar sesión en BioGenAnalyzer.
2. Acceder al módulo **Consulta y Análisis Genómico y Proteico**.
3. Buscar un gen de interés y consultar su información.
4. Explorar los transcritos disponibles y seleccionar una secuencia mRNA.
5. Utilizar la opción de transferencia al analizador de variantes.
6. Revisar la secuencia de referencia y las coordenadas CDS transferidas.
7. Introducir la secuencia experimental en el módulo **Análisis de Variantes Genéticas**.
8. Ejecutar el análisis y explorar las variantes y sus posibles consecuencias moleculares.
9. Acceder al módulo **Predicción de Riesgo de Diabetes** para realizar una clasificación experimental a partir de las variables solicitadas.

## Consideraciones y limitaciones

- BioGenAnalyzer es un proyecto académico y experimental.
- El análisis de variantes no determina si una variante es patogénica o benigna.
- La interpretación de las consecuencias a nivel proteico depende de la correcta selección de la región codificante y del marco de lectura.
- El módulo de variantes compara las secuencias proporcionadas por el usuario y no realiza búsquedas externas de referencia por sí mismo.
- Las consultas a NCBI y UniProtKB dependen de la disponibilidad de los servicios externos y de sus respectivas políticas de uso.
- Las estructuras tridimensionales se consultan mediante enlaces a recursos externos; no se ofrece un visor estructural propio.
- El modelo de diabetes es experimental y no constituye una herramienta de diagnóstico médico.
- Las probabilidades de clasificación no deben interpretarse como probabilidades clínicas individuales.
- El modelo de diabetes no ha sido validado específicamente en la población colombiana.
- La disponibilidad de algunas secuencias y anotaciones depende de los registros existentes en las bases de datos consultadas.

## Créditos y fuentes de información

BioGenAnalyzer utiliza herramientas y recursos públicos de terceros:

- **NCBI:** información de genes, genomas y secuencias biológicas. [https://www.ncbi.nlm.nih.gov/](https://www.ncbi.nlm.nih.gov/)
- **UniProtKB:** secuencias y anotaciones funcionales de proteínas. [https://www.uniprot.org/](https://www.uniprot.org/)
- **AlphaFold Protein Structure Database:** información de estructuras proteicas predichas. [https://alphafold.ebi.ac.uk/](https://alphafold.ebi.ac.uk/)
- **RCSB Protein Data Bank:** información de estructuras tridimensionales de macromoléculas. [https://www.rcsb.org/](https://www.rcsb.org/)
- **UCI Machine Learning Repository:** conjunto de datos CDC Diabetes Health Indicators. [https://archive.ics.uci.edu/dataset/891/cdc+diabetes+health+indicators](https://archive.ics.uci.edu/dataset/891/cdc+diabetes+health+indicators)
- **Scikit-learn:** biblioteca utilizada para el desarrollo del modelo de aprendizaje automático. [https://scikit-learn.org/](https://scikit-learn.org/)
- **Biopython:** herramientas bioinformáticas utilizadas en el procesamiento y análisis de secuencias. [https://biopython.org/](https://biopython.org/)

BioGenAnalyzer es un proyecto académico independiente y no está afiliado, patrocinado ni respaldado por NCBI, NIH, UniProt, UCI ni las demás entidades mencionadas.

El uso de los recursos externos está sujeto a sus respectivas políticas, licencias y condiciones de uso.

## Autoría

**BioGenAnalyzer**  
Proyecto académico de formación en Análisis y Desarrollo de Software (ADSO).

**Versión del proyecto:** 1.0.0.