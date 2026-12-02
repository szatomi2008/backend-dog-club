import express from "express";
import mysql from "mysql2/promise";

const PORT = process.env.PORT || 3000;

const pool = mysql.createPool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "dog_club",
    charset: "utf8mb4",
    dateStrings: ["DATE"],
    decimalNumbers: true,
});

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function send(res, data, status = 200) {
    res.status(status).json({ data, error: null });
}

function parseId(value, name = "id") {
    if (!/^[1-9]\d*$/.test(value)) {
        throw new HttpError(400, `Invalid '${name}': must be a positive integer`);
    }
    return Number(value);
}

function parseChoice(value, name, choices, fallback) {
    if (value === undefined) {
        return fallback;
    }
    if (!choices.includes(value)) {
        throw new HttpError(400, `Invalid '${name}': must be one of ${choices.join(", ")}`);
    }
    return value;
}

function parseInteger(value, name, min, max, fallback) {
    if (value === undefined) {
        return fallback;
    }
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
        const range = max === Number.MAX_SAFE_INTEGER ? `at least ${min}` : `between ${min} and ${max}`;
        throw new HttpError(400, `Invalid '${name}': must be ${range}`);
    }
    return number;
}

function parseNumber(value, name) {
    if (value === undefined) {
        return undefined;
    }
    const number = Number(value);
    if (value === "" || !Number.isFinite(number)) {
        throw new HttpError(400, `Invalid '${name}': must be a number`);
    }
    return number;
}

function parseBoolean(value, name) {
    if (value === undefined) {
        return undefined;
    }
    if (["1", "true"].includes(value)) {
        return true;
    }
    if (["0", "false"].includes(value)) {
        return false;
    }
    throw new HttpError(400, `Invalid '${name}': must be true or false`);
}

function parseGender(value) {
    if (value !== undefined && !["0", "1"].includes(value)) {
        throw new HttpError(400, "Invalid 'is_girl': must be 0 or 1");
    }
    return value === undefined ? undefined : Number(value);
}

function checkText(body, field, max, required = false) {
    const value = body[field] ?? null;
    if (value === null || value === "") {
        if (required) {
            throw new HttpError(400, `Field '${field}' is required`);
        }
        return null;
    }
    if (typeof value !== "string" || value.length > max || value.trim() === "") {
        throw new HttpError(400, `Field '${field}' must be a text of 1-${max} characters`);
    }
    return value.trim();
}

function checkDate(body, field, required = false) {
    const value = body[field] ?? null;
    if (value === null) {
        if (required) {
            throw new HttpError(400, `Field '${field}' is required`);
        }
        return null;
    }
    const valid = typeof value === "string"
        && /^\d{4}-\d{2}-\d{2}$/.test(value)
        && !Number.isNaN(Date.parse(value))
        && new Date(value).toISOString().startsWith(value);
    if (!valid) {
        throw new HttpError(400, `Field '${field}' must be a date (YYYY-MM-DD)`);
    }
    return value;
}

function checkOwnerId(value) {
    if (value !== null && !(Number.isInteger(value) && value > 0)) {
        throw new HttpError(400, "Field 'owner_id' must be a positive integer or null");
    }
    return value;
}

function requireFields(body, fields) {
    for (const field of fields) {
        if (body[field] === undefined) {
            throw new HttpError(400, `Field '${field}' is required`);
        }
    }
}

function readOwner(body) {
    const owner = {
        name: checkText(body, "name", 100, true),
        email: checkText(body, "email", 120),
        phone: checkText(body, "phone", 20),
        city: checkText(body, "city", 80),
    };
    if (owner.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner.email)) {
        throw new HttpError(400, "Field 'email' must be a valid email address");
    }
    return owner;
}

function readDog(body) {
    const name = checkText(body, "name", 50, true);
    if (typeof body.is_girl !== "boolean") {
        throw new HttpError(400, "Field 'is_girl' must be true or false");
    }
    const bornAt = checkDate(body, "born_at", true);
    if (new Date(bornAt) > new Date()) {
        throw new HttpError(400, "Field 'born_at' cannot be in the future");
    }
    const weight = body.weight_kg ?? null;
    if (weight !== null && !(typeof weight === "number" && weight > 0 && weight < 1000)) {
        throw new HttpError(400, "Field 'weight_kg' must be a number greater than 0");
    }
    return {
        name,
        is_girl: body.is_girl,
        born_at: bornAt,
        breed: checkText(body, "breed", 60),
        weight_kg: weight,
        color: checkText(body, "color", 30),
        adopted_at: checkDate(body, "adopted_at"),
        owner_id: checkOwnerId(body.owner_id ?? null),
    };
}

function toDog(row) {
    return { ...row, is_girl: Boolean(row.is_girl) };
}

function buildWhere(conditions) {
    const active = conditions.filter(([, value]) => value !== undefined);
    return {
        where: active.length ? `WHERE ${active.map(([sql]) => sql).join(" AND ")}` : "",
        values: active.map(([, value]) => value),
    };
}

async function findOwner(id) {
    const [rows] = await pool.query("SELECT * FROM owners WHERE id = ?", [id]);
    if (rows.length === 0) {
        throw new HttpError(404, `Owner with id ${id} not found`);
    }
    return rows[0];
}

async function findDog(id) {
    const [rows] = await pool.query("SELECT * FROM dogs WHERE id = ?", [id]);
    if (rows.length === 0) {
        throw new HttpError(404, `Dog with id ${id} not found`);
    }
    return toDog(rows[0]);
}

async function findDogWithOwner(id) {
    const [rows] = await pool.query(
        `SELECT d.id, d.name, d.is_girl, d.born_at, d.breed, d.weight_kg, d.color, d.adopted_at,
                TIMESTAMPDIFF(YEAR, d.born_at, CURDATE()) AS age_years,
                o.id AS o_id, o.name AS o_name, o.city AS o_city, o.email AS o_email
         FROM dogs d
         LEFT JOIN owners o ON o.id = d.owner_id
         WHERE d.id = ?`,
        [id]
    );
    if (rows.length === 0) {
        throw new HttpError(404, `Dog with id ${id} not found`);
    }
    const { o_id, o_name, o_city, o_email, ...dog } = rows[0];
    const owner = o_id === null ? null : { id: o_id, name: o_name, city: o_city, email: o_email };
    return { ...toDog(dog), owner };
}

const app = express();
app.use(express.json());

app.get("/api/owners", async (req, res) => {
    const { city, search } = req.query;
    const sort = parseChoice(req.query.sort, "sort", ["name", "city", "created_at"], "name");
    const order = parseChoice(req.query.order, "order", ["asc", "desc"], "asc");
    const limit = parseInteger(req.query.limit, "limit", 1, 100, 20);
    const offset = parseInteger(req.query.offset, "offset", 0, Number.MAX_SAFE_INTEGER, 0);

    const { where, values } = buildWhere([
        ["city = ?", city],
        ["name LIKE ?", search === undefined ? undefined : `%${search}%`],
    ]);

    const [items] = await pool.query(
        `SELECT * FROM owners ${where} ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`,
        [...values, limit, offset]
    );
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM owners ${where}`, values);

    send(res, { items, total, limit, offset });
});

app.get("/api/owners/:id", async (req, res) => {
    send(res, await findOwner(parseId(req.params.id)));
});

app.get("/api/owners/:id/dogs", async (req, res) => {
    const id = parseId(req.params.id);
    const isGirl = parseGender(req.query.is_girl);
    const sort = parseChoice(req.query.sort, "sort", ["name", "born_at", "weight_kg"], "born_at");
    const order = parseChoice(req.query.order, "order", ["asc", "desc"], "asc");
    const owner = await findOwner(id);

    const { where, values } = buildWhere([
        ["owner_id = ?", id],
        ["is_girl = ?", isGirl],
    ]);
    const [rows] = await pool.query(
        `SELECT id, name, is_girl, born_at, breed, weight_kg, color, adopted_at
         FROM dogs ${where} ORDER BY ${sort} ${order}`,
        values
    );

    send(res, {
        owner: { id: owner.id, name: owner.name, city: owner.city },
        dogs: rows.map(toDog),
    });
});

app.post("/api/owners", async (req, res) => {
    const { name, email, phone, city } = readOwner(req.body ?? {});
    const [result] = await pool.query(
        "INSERT INTO owners (name, email, phone, city) VALUES (?, ?, ?, ?)",
        [name, email, phone, city]
    );
    send(res, await findOwner(result.insertId), 201);
});

app.put("/api/owners/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const body = req.body ?? {};
    requireFields(body, ["name", "email", "phone", "city"]);
    const { name, email, phone, city } = readOwner(body);

    const [result] = await pool.query(
        "UPDATE owners SET name = ?, email = ?, phone = ?, city = ? WHERE id = ?",
        [name, email, phone, city, id]
    );
    if (result.affectedRows === 0) {
        throw new HttpError(404, `Owner with id ${id} not found`);
    }
    send(res, await findOwner(id));
});

app.delete("/api/owners/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const [[{ count }]] = await pool.query("SELECT COUNT(*) AS count FROM dogs WHERE owner_id = ?", [id]);
    const [result] = await pool.query("DELETE FROM owners WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
        throw new HttpError(404, `Owner with id ${id} not found`);
    }
    send(res, { id, deleted: true, dogs_orphaned: count });
});

app.get("/api/dogs", async (req, res) => {
    const { breed, search } = req.query;
    const isGirl = parseGender(req.query.is_girl);
    const ownerId = req.query.owner_id === undefined ? undefined : parseId(req.query.owner_id, "owner_id");
    const hasOwner = parseBoolean(req.query.has_owner, "has_owner");
    const minWeight = parseNumber(req.query.min_weight, "min_weight");
    const maxWeight = parseNumber(req.query.max_weight, "max_weight");
    const sort = parseChoice(req.query.sort, "sort", ["name", "born_at", "weight_kg"], "name");
    const order = parseChoice(req.query.order, "order", ["asc", "desc"], "asc");
    const limit = parseInteger(req.query.limit, "limit", 1, 100, 20);
    const offset = parseInteger(req.query.offset, "offset", 0, Number.MAX_SAFE_INTEGER, 0);

    const { where, values } = buildWhere([
        ["breed = ?", breed],
        ["is_girl = ?", isGirl],
        ["owner_id = ?", ownerId],
        ["(owner_id IS NOT NULL) = ?", hasOwner],
        ["weight_kg >= ?", minWeight],
        ["weight_kg <= ?", maxWeight],
        ["name LIKE ?", search === undefined ? undefined : `%${search}%`],
    ]);

    const [rows] = await pool.query(
        `SELECT * FROM dogs ${where} ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`,
        [...values, limit, offset]
    );
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM dogs ${where}`, values);

    send(res, { items: rows.map(toDog), total, limit, offset });
});

app.get("/api/dogs/stats/by-breed", async (req, res) => {
    const minCount = parseInteger(req.query.min_count, "min_count", 1, Number.MAX_SAFE_INTEGER, 1);
    const withOwnersOnly = parseBoolean(req.query.with_owners_only, "with_owners_only");

    const [breeds] = await pool.query(
        `SELECT d.breed,
                COUNT(*) AS dog_count,
                ROUND(AVG(d.weight_kg), 2) AS avg_weight,
                ROUND(AVG(TIMESTAMPDIFF(YEAR, d.born_at, CURDATE())), 1) AS avg_age_years,
                SUM(CASE WHEN o.id IS NOT NULL THEN 1 ELSE 0 END) AS with_owner_count
         FROM dogs d
         LEFT JOIN owners o ON o.id = d.owner_id
         WHERE d.breed IS NOT NULL ${withOwnersOnly ? "AND o.id IS NOT NULL" : ""}
         GROUP BY d.breed
         HAVING COUNT(*) >= ?
         ORDER BY dog_count DESC, d.breed`,
        [minCount]
    );

    send(res, { breeds, total_breeds: breeds.length });
});

app.get("/api/dogs/:id", async (req, res) => {
    send(res, await findDogWithOwner(parseId(req.params.id)));
});

app.post("/api/dogs", async (req, res) => {
    const dog = readDog(req.body ?? {});
    if (dog.owner_id !== null) {
        await findOwner(dog.owner_id);
    }
    const [result] = await pool.query("INSERT INTO dogs SET ?", [dog]);
    send(res, await findDog(result.insertId), 201);
});

app.put("/api/dogs/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const body = req.body ?? {};
    requireFields(body, ["name", "is_girl", "born_at", "breed", "weight_kg", "color", "adopted_at", "owner_id"]);
    const dog = readDog(body);

    await findDog(id);
    if (dog.owner_id !== null) {
        await findOwner(dog.owner_id);
    }
    await pool.query("UPDATE dogs SET ? WHERE id = ?", [dog, id]);
    send(res, await findDogWithOwner(id));
});

app.put("/api/dogs/:id/owner", async (req, res) => {
    const id = parseId(req.params.id);
    const body = req.body ?? {};
    requireFields(body, ["owner_id"]);
    const ownerId = checkOwnerId(body.owner_id);

    const dog = await findDog(id);
    if (ownerId !== null) {
        await findOwner(ownerId);
    }
    await pool.query("UPDATE dogs SET owner_id = ? WHERE id = ?", [ownerId, id]);
    send(res, { dog_id: id, owner_id: ownerId, previous_owner_id: dog.owner_id });
});

app.delete("/api/dogs/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const [result] = await pool.query("DELETE FROM dogs WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
        throw new HttpError(404, `Dog with id ${id} not found`);
    }
    send(res, { id, deleted: true });
});

app.use((req, res) => {
    res.status(404).json({ error: "Endpoint not found", data: null });
});

app.use((error, req, res, next) => {
    let status = error.status || 500;
    let message = error.message;

    if (error.code === "ER_DUP_ENTRY") {
        status = 409;
        message = "Email already in use";
    } else if (error.type === "entity.parse.failed") {
        message = "Invalid JSON body";
    } else if (status === 500) {
        console.error(error);
        message = "Internal server error";
    }

    res.status(status).json({ error: message, data: null });
});

app.listen(PORT, () => {
    console.log(`Dog Club API: http://localhost:${PORT}`);
});
