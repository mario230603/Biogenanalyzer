# Base de datos - BioGenAnalyzer

## 1. Descripción

BioGenAnalyzer utiliza MariaDB/MySQL como sistema de gestión de base de datos. Durante el desarrollo, se empleó XAMPP para administrar el servicio de base de datos y phpMyAdmin para gestionar su estructura.

La base de datos se denomina `biogenanalyzer` y almacena la información de las cuentas de usuario necesarias para los procesos de registro y autenticación del sistema.

## 2. Estructura de la base de datos

La base de datos contiene actualmente una tabla:

### Tabla: users

Esta tabla almacena la información de los usuarios registrados en BioGenAnalyzer.

| Campo | Tipo de dato | Restricciones | Descripción |
|---|---|---|---|
| id | INT(11) | PRIMARY KEY, AUTO_INCREMENT, NOT NULL | Identificador único del usuario. |
| nombre | VARCHAR(100) | NOT NULL | Nombre del usuario. |
| apellido | VARCHAR(100) | NOT NULL | Apellido del usuario. |
| correo | VARCHAR(100) | NOT NULL, UNIQUE | Correo electrónico del usuario. |
| password | VARCHAR(255) | NOT NULL | Hash de la contraseña del usuario. |

### Características de la tabla

- Motor de almacenamiento: InnoDB.
- Conjunto de caracteres: utf8mb4.
- Cotejamiento: utf8mb4_unicode_ci.
- Clave primaria: id.
- Restricción de unicidad: correo.
- Campo autoincremental: id.
- Relaciones con otras tablas: no existen en la versión actual.

Las contraseñas se almacenan mediante hashes generados con Argon2id, evitando guardar las contraseñas originales en texto plano.

## 3. Requisitos

Para utilizar la base de datos se requiere:

- XAMPP con MariaDB/MySQL.
- phpMyAdmin.
- Archivo de respaldo `biogenanalyzer.sql`.

Configuración utilizada durante el desarrollo:

| Parámetro | Valor |
|---|---|
| Nombre de la base de datos | biogenanalyzer |
| Host | 127.0.0.1 |
| Puerto | 3308 |
| Motor | MariaDB 10.4.32 |

Estos valores corresponden al entorno de desarrollo y pueden modificarse según la instalación.

## 4. Instalación e importación

Para crear la base de datos e importar su estructura, seguir estos pasos:

1. Abrir el panel de control de XAMPP.
2. Iniciar el servicio MySQL.
3. Abrir phpMyAdmin desde el navegador.
4. Crear una base de datos llamada `biogenanalyzer`.
5. Seleccionar el cotejamiento `utf8mb4_unicode_ci`.
6. Seleccionar la base de datos creada.
7. Ingresar a la opción **Importar**.
8. Seleccionar el archivo `biogenanalyzer.sql`.
9. Ejecutar la importación.

Al finalizar, phpMyAdmin mostrará la tabla `users` con su estructura correspondiente.

## 5. Archivo SQL

El directorio contiene el siguiente archivo:

- `biogenanalyzer.sql`: respaldo de la estructura de la tabla `users`, incluyendo sus campos, restricciones, índices y configuración AUTO_INCREMENT.

El archivo se exportó sin registros de usuarios, por lo que la tabla se crea vacía y está preparada para almacenar nuevas cuentas mediante el proceso de registro de BioGenAnalyzer.

## 6. Consideraciones

- La base de datos almacena únicamente información relacionada con las cuentas de usuario en la versión actual.
- Los análisis de variantes genéticas, las clasificaciones del módulo de diabetes y las consultas genómicas no se almacenan como historial en esta base de datos.
- La autenticación utiliza contraseñas almacenadas mediante hashes Argon2id y mecanismos de sesión basados en JWT.
- Las credenciales de conexión deben configurarse en el archivo `.env` del backend y no deben publicarse en el repositorio.

---

**Proyecto:** BioGenAnalyzer  
**Tecnología:** MariaDB/MySQL  
**Herramienta de administración:** phpMyAdmin (XAMPP)