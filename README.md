# BioGenAnalyzer

**Plataforma web para el análisis de variantes genéticas, consulta de información genómica y proteica, y clasificación experimental de indicadores relacionados con la diabetes.**

## Descripción del proyecto

BioGenAnalyzer es una aplicación web desarrollada como proyecto académico de formación en Análisis y Desarrollo de Software (ADSO). Su propósito es integrar herramientas bioinformáticas y técnicas de aprendizaje automático en una plataforma que facilite la consulta y exploración de información biológica.

La aplicación cuenta con tres módulos principales:

1. **Análisis de Variantes Genéticas:** compara una secuencia de referencia con una secuencia experimental para identificar diferencias nucleotídicas y explorar sus posibles consecuencias a nivel de proteínas.
2. **Predicción de riesgo de diabetes:** utiliza un modelo de aprendizaje automático para clasificar registros a partir de variables demográficas, antecedentes de salud y hábitos.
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
- Cálculo de identidad entre las secuencias.
- Análisis básico y avanzado.
- Identificación de la región codificante (CDS).
- Traducción de secuencias codificantes a aminoácidos.
- Exploración de consecuencias moleculares, como variantes sinónimas, cambios de aminoácidos, aparición o pérdida de codones STOP y alteraciones del marco de lectura.
- Visualización de secuencias y resultados del análisis.

El módulo permite utilizar una secuencia de referencia introducida por el usuario o transferida desde el módulo de consulta genómica y proteica.

**Importante:** el análisis de consecuencias moleculares no determina patogenicidad, diagnóstico ni relevancia clínica de las variantes.

### 2. Predicción de riesgo de diabetes

Este módulo utiliza un modelo de aprendizaje automático desarrollado con Scikit-learn.

Características principales:

- Recibe 21 variables de entrada.
- Valida los valores y rangos de las variables.
- Calcula las probabilidades de pertenencia a las clases del modelo.
- Permite utilizar dos umbrales de clasificación.
- Presenta el resultado de la clasificación y una advertencia sobre sus limitaciones.

**Modelo utilizado**

- Algoritmo: `HistGradientBoostingClassifier`.
- Biblioteca: Scikit-learn.
- Nombre: BioGenAnalyzer Diabetes Model.
- Versión: 1.0.0.
- Variables predictoras: 21.
- Umbral principal: 0.71.
- Umbral alternativo: 0.65.

**Conjunto de datos**

El modelo utiliza el conjunto de datos *CDC Diabetes Health Indicators*, disponible a través del repositorio UCI Machine Learning Repository.

- Registros de entrenamiento: 202.943.
- Registros de prueba: 50.737.
- Total de registros: 253.680.

**Limitaciones:** se trata de una herramienta académica y experimental. La clase positiva agrupa registros de prediabetes y diabetes reportadas. El conjunto de datos procede de encuestas realizadas en Estados Unidos en 2015 y el modelo no ha sido validado en la población colombiana. Las probabilidades generadas no representan un riesgo clínico individual ni constituyen un diagnóstico médico.

### 3. Consulta y Análisis Genómico y Proteico

Este módulo integra recursos públicos de NCBI y UniProtKB para consultar y explorar información biológica.

Sus funcionalidades incluyen:

- Búsqueda de genes mediante identificador, símbolo o nombre.
- Consulta de información de organismos como Homo sapiens, Mus musculus, Rattus norvegicus, Drosophila melanogaster y Saccharomyces cerevisiae.
- Visualización de ubicación cromosómica, coordenadas, orientación y estructura génica.
- Consulta de transcritos RefSeq.
- Recuperación y visualización de secuencias de mRNA.
- Consulta de secuencias de proteínas.
- Exploración de anotaciones funcionales de UniProtKB.
- Consulta de dominios, regiones, sitios activos y otras características proteicas.
- Exploración de términos Gene Ontology.
- Acceso a recursos externos de estructuras tridimensionales, como AlphaFold DB y RCSB PDB.
- Copia y descarga de secuencias en formato FASTA.

**Integración con el módulo de variantes**

El usuario puede consultar un gen, seleccionar un transcrito mRNA y utilizar la funcionalidad de transferencia al detector de variantes. Esta operación permite enviar la secuencia de referencia y las coordenadas de la región codificante (CDS) al módulo de análisis de variantes.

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

- MySQL/MariaDB incluido en XAMPP.
- phpMyAdmin para la administración de la base de datos.

### Fuentes de información biológica

- NCBI.
- UniProtKB.
- AlphaFold DB.
- RCSB PDB.

## Arquitectura del proyecto

BioGenAnalyzer utiliza una arquitectura cliente-servidor:

- **Frontend:** presenta la interfaz gráfica y permite la interacción del usuario.
- **Backend:** procesa las solicitudes, aplica la lógica de los módulos y se comunica con la base de datos y los servicios externos.
- **Base de datos:** almacena la información de los usuarios.
- **Servicios externos:** proporcionan información genómica, proteica y anotaciones biológicas.

La comunicación entre frontend y backend se realiza mediante solicitudes HTTP a una API desarrollada con FastAPI.

## Estructura de carpetas

La organización principal del proyecto es la siguiente:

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
│   ├── requirements.txt
│   └── .env
│
├── database/
│
├── docs/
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
│   └── .env
│
└── README.md
```

## Requisitos previos

Antes de ejecutar el proyecto, se recomienda disponer de:

- Windows.
- Python compatible con las dependencias del proyecto.
- Node.js y npm compatibles con la versión de Vite utilizada.
- XAMPP.
- MySQL/MariaDB de XAMPP.
- Un navegador web actualizado.
- Conexión a Internet para las consultas a NCBI y UniProtKB.

## Instalación y configuración

### 1. Obtener el proyecto

Clonar el repositorio:

```bash
git clone URL_DEL_REPOSITORIO
```

Ingresar a la carpeta:

```bash
cd BioGenAnalyzer
```

Si el proyecto ya se encuentra en el equipo, abrir directamente su carpeta raíz.

### 2. Configurar la base de datos

1. Abrir el panel de control de XAMPP.
2. Iniciar los servicios Apache y MySQL.
3. Abrir phpMyAdmin desde el navegador:

```text
http://localhost/phpmyadmin
```

4. Crear una base de datos llamada `biogenanalyzer`.
5. Configurar la conexión con los datos correspondientes al entorno local.

La tabla de usuarios debe tener la siguiente estructura:

| Campo | Tipo | Restricción |
|---|---|---|
| id | INT(11) | Clave primaria, autoincremental |
| nombre | VARCHAR(100) | No nulo |
| apellido | VARCHAR(100) | No nulo |
| correo | VARCHAR(100) | No nulo, único |
| password | VARCHAR(255) | No nulo |

Si la tabla todavía no existe, puede crearse desde la pestaña SQL de phpMyAdmin:

```sql
CREATE DATABASE IF NOT EXISTS biogenanalyzer
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE biogenanalyzer;

CREATE TABLE IF NOT EXISTS users (
    id INT(11) NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    correo VARCHAR(100) NOT NULL,
    password VARCHAR(255) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_correo (correo)
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_unicode_ci;
```

**Nota:** este script crea la estructura de la tabla, no los usuarios existentes. No es necesario insertar manualmente contraseñas; el registro de la aplicación se encarga de almacenarlas mediante hash.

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

Crear el archivo `.env` dentro de la carpeta `backend` y configurar las variables de entorno:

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

Verificar que los archivos del modelo de diabetes estén disponibles:

```text
backend/
└── models/
    ├── diabetes_model.joblib
    └── diabetes_metadata.json
```

Ejecutar el backend desde la carpeta `backend`:

```powershell
uvicorn app.main:app --reload
```

El servidor estará disponible en:

```text
http://127.0.0.1:8000
```

La documentación interactiva de la API estará disponible en:

```text
http://127.0.0.1:8000/docs
```

También se puede consultar:

```text
http://127.0.0.1:8000/health
```

Y el estado de conexión con la base de datos:

```text
http://127.0.0.1:8000/health/database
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

Crear el archivo `.env` dentro de la carpeta `frontend`:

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

Mantener abiertas las terminales del backend y frontend mientras se utiliza la aplicación.

## Autenticación y seguridad

BioGenAnalyzer incorpora un sistema de autenticación de usuarios que incluye:

- Registro de usuarios.
- Inicio de sesión.
- Almacenamiento de contraseñas mediante hash.
- Generación y validación de tokens JWT.
- Protección de rutas y funcionalidades que requieren autenticación.
- Verificación de la identidad del usuario mediante el endpoint `/auth/me`.

El token de acceso se gestiona en el frontend durante la sesión.

Las claves secretas y credenciales deben mantenerse en archivos de entorno que no se publiquen en el repositorio.

## Endpoints principales

Los siguientes son algunos de los endpoints utilizados por la aplicación:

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
| POST | `/api/diabetes/predict` | Predicción mediante el modelo de diabetes |
| POST | `/api/variantes/analizar` | Análisis de variantes genéticas |

La documentación interactiva de FastAPI (`/docs`) permite consultar los esquemas y probar los endpoints disponibles.

## Flujo de uso recomendado

1. Registrarse e iniciar sesión en BioGenAnalyzer.
2. Acceder al módulo **Consulta y Análisis Genómico y Proteico**.
3. Buscar un gen de interés y consultar su información.
4. Explorar los transcritos disponibles y seleccionar una secuencia mRNA.
5. Utilizar la opción de transferencia al detector de variantes.
6. Revisar la secuencia de referencia y las coordenadas CDS transferidas.
7. Introducir la secuencia experimental en el módulo **Análisis de Variantes Genéticas**.
8. Ejecutar el análisis y explorar las variantes y sus posibles consecuencias moleculares.
9. Acceder al módulo **Predicción de riesgo de diabetes** para realizar una clasificación experimental a partir de las variables solicitadas.

## Consideraciones y limitaciones

- BioGenAnalyzer es un proyecto académico y experimental.
- El análisis de variantes no determina si una variante es patogénica o benigna.
- La interpretación de consecuencias proteicas depende de la correcta selección de la región codificante y del marco de lectura.
- Las consultas a NCBI y UniProtKB dependen de la disponibilidad de los servicios externos y de sus políticas de uso.
- Las estructuras tridimensionales se consultan mediante enlaces a recursos externos.
- El modelo de diabetes no constituye una herramienta de diagnóstico médico.
- Las probabilidades de clasificación del modelo no deben interpretarse como probabilidades clínicas individuales.
- El modelo de diabetes no ha sido validado específicamente en la población colombiana.

## Créditos y fuentes de información

BioGenAnalyzer utiliza recursos públicos y herramientas de terceros:

- **NCBI:** información de genes, genomas y secuencias biológicas. [https://www.ncbi.nlm.nih.gov/](https://www.ncbi.nlm.nih.gov/)
- **UniProtKB:** secuencias y anotaciones funcionales de proteínas. [https://www.uniprot.org/](https://www.uniprot.org/)
- **AlphaFold Protein Structure Database:** información de estructuras proteicas predichas. [https://alphafold.ebi.ac.uk/](https://alphafold.ebi.ac.uk/)
- **RCSB Protein Data Bank:** información de estructuras tridimensionales de macromoléculas. [https://www.rcsb.org/](https://www.rcsb.org/)
- **UCI Machine Learning Repository:** conjunto de datos CDC Diabetes Health Indicators. [https://archive.ics.uci.edu/dataset/891/cdc+diabetes+health+indicators](https://archive.ics.uci.edu/dataset/891/cdc+diabetes+health+indicators)
- **Scikit-learn:** biblioteca utilizada para el modelo de aprendizaje automático. [https://scikit-learn.org/](https://scikit-learn.org/)

BioGenAnalyzer es un proyecto académico independiente y no está afiliado, patrocinado ni respaldado por NCBI, NIH, UniProt, UCI ni las demás entidades mencionadas.

El uso de los recursos externos está sujeto a sus respectivas políticas, licencias y condiciones de uso.

## Autoría

**BioGenAnalyzer**  
Proyecto académico de formación en Análisis y Desarrollo de Software (ADSO).

**Versión del proyecto:** 1.0.0