const HttpError = require("../shared/httpError");

function validate(schema, property = "body") {
    return (req, res, next) => {
        const parsed = schema.safeParse(req[property]);
        if (!parsed.success) {
            const error = new HttpError(400, "VALIDATION_ERROR", "Revisa los campos indicados.");
            error.details = parsed.error.issues.slice(0, 10).map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
            }));
            return next(error);
        }
        if (property === "query") req.validatedQuery = parsed.data;
        else if (property === "params") req.validatedParams = parsed.data;
        else req.body = parsed.data;
        return next();
    };
}

module.exports = validate;
