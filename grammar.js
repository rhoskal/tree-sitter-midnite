/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// Midnite has no layout tokens. A declaration ends when the next token
// can't continue its expression, even in the middle of a line.
const PREC = {
  or: 1,
  and: 2,
  not: 3,
  comparison: 4,
  pipe: 5,
  list: 6,
  concat: 7,
  add: 8,
  multiply: 9,
  negate: 10,
  power: 11,
};

const upper = /[A-Z][a-zA-Z0-9_]*/;
const lower = /[a-z][a-zA-Z0-9_]*/;
const privateName = /_[a-zA-Z0-9_]+/;
const digits = /[0-9](_?[0-9])*/;
const decimal = seq(digits, ".", digits, optional(/e-?[0-9]+/));
const dot = token.immediate(".");

export const contextualNames = ["effect", "constraint", "implement", "foreign"];

// A public function signature has the same shape as a foreign function
// without `foreign` (unlike an operation, it may have `uses` and `where`).
/** @param {GrammarSymbols<string>} $ */
export function signature($) {
  return [
    "fun",
    field("name", $._value_name),
    field("parameters", alias($._typed_parameters, $.parameters)),
    optional(field("uses", $.uses_clause)),
    ":",
    field("return_type", $.type_expression),
    optional(field("where", $.where_clause)),
  ];
}

export default grammar({
  name: "midnite",

  extras: ($) => [/[ \t\r\n]/, $.doc_comment, $.comment],
  word: ($) => $._word,
  reserved: {
    global: (_) => [
      "fun",
      "fn",
      "let",
      "in",
      "if",
      "then",
      "else",
      "and",
      "or",
      "not",
      "div",
      "mod",
      "type",
      "match",
      "handle",
      "with",
      "end",
      "where",
      "module",
      "import",
      "exposing",
      "as",
    ],
  },
  supertypes: ($) => [$.declaration, $.type_expression, $.expression, $.pattern],
  inline: ($) => [$._update_constructor],

  // Parentheses preserve a pipe target or an update constructor. We need to
  // see past ')' to distinguish x |> (f()) from x |> (f())(), and (C)(..p, x)
  // from an ordinary call (C)(x).
  conflicts: ($) => [
    [$._pipe_call, $._primary],
    [$._operand, $._grouped_constructor],
  ],

  rules: {
    source_file: ($) =>
      seq(optional($.module_declaration), repeat($.import_declaration), repeat($.declaration)),

    module_declaration: ($) =>
      seq("module", field("name", $.module_name), field("exposing", $.exposing_list)),

    import_declaration: ($) =>
      seq(
        "import",
        field("module", $.module_name),
        optional(seq("as", field("alias", alias($._upper, $.module_identifier)))),
        optional(field("exposing", $.exposing_list)),
      ),

    module_name: ($) =>
      seq(
        alias($._upper, $.module_identifier),
        repeat(seq(dot, alias($._next_upper, $.module_identifier))),
      ),

    exposing_list: ($) =>
      seq("exposing", "(", commaSep1(choice($._value_name, $.exposed_type)), ")"),

    exposed_type: ($) =>
      seq(field("name", alias($._upper, $.type_identifier)), optional(seq("(", "..", ")"))),

    declaration: ($) =>
      choice(
        $.value_declaration,
        $.function_declaration,
        $.type_declaration,
        $.effect_declaration,
        $.constraint_declaration,
        $.implementation_declaration,
        $.foreign_function_declaration,
        $.foreign_effect_declaration,
      ),

    // These four words can also start a declaration as ordinary value names.
    // `uses`, `fits` and `for` are contextual in unambiguous positions.
    value_declaration: ($) =>
      seq(
        field(
          "name",
          choice($._identifier, ...contextualNames.map((name) => alias(name, $.identifier))),
        ),
        optional($._annotation),
        "=",
        field("body", $.expression),
      ),

    function_declaration: ($) =>
      seq(
        "fun",
        field("name", $._value_name),
        field("parameters", $.parameters),
        optional(field("uses", $.uses_clause)),
        optional(seq(":", field("return_type", $.type_expression))),
        optional(field("where", $.where_clause)),
        "=",
        field("body", $.expression),
      ),

    parameters: ($) => seq("(", withNamed($.parameter, $.named_parameter), ")"),
    parameter: ($) => seq($._parameter_name, optional($._annotation)),
    named_parameter: ($) => seq($._named_parameter_name, optional($._annotation)),
    _parameter_name: ($) => field("name", choice($._identifier, $.wildcard)),
    _named_parameter_name: ($) => seq("~", field("name", alias($._next_lower, $.identifier))),
    _annotation: ($) => seq(":", field("type", $.type_expression)),

    // Signatures without bodies require annotations, but expose the same CST.
    _typed_parameters: ($) =>
      seq(
        "(",
        withNamed(
          alias($._typed_parameter, $.parameter),
          alias($._typed_named_parameter, $.named_parameter),
        ),
        ")",
      ),
    _typed_parameter: ($) => seq($._parameter_name, $._annotation),
    _typed_named_parameter: ($) => seq($._named_parameter_name, $._annotation),

    type_declaration: ($) =>
      seq(
        "type",
        field("name", alias($._upper, $.type_identifier)),
        optional(field("parameters", $.type_parameters)),
        "=",
        choice(
          $.constructor_declaration,
          seq(
            optional("|"),
            $.constructor_declaration,
            repeat1(seq("|", $.constructor_declaration)),
          ),
        ),
      ),

    type_parameters: ($) => seq("<", commaSep1(alias($._word, $.type_variable)), ">"),

    constructor_declaration: ($) =>
      seq(
        field("name", alias($._upper, $.constructor_identifier)),
        optional(field("fields", $.constructor_fields)),
      ),

    constructor_fields: ($) =>
      seq("(", choice(commaSep1($.field_declaration), commaSep1($.type_expression)), ")"),

    field_declaration: ($) =>
      seq(field("name", $._identifier), ":", field("type", $.type_expression)),

    effect_declaration: ($) =>
      seq(
        "effect",
        field("name", alias($._upper, $.effect_identifier)),
        "=",
        repeat1(field("operation", $.function_signature)),
        "end",
      ),

    constraint_declaration: ($) =>
      seq(
        "constraint",
        field("name", alias($._upper, $.constraint_identifier)),
        "<",
        field("parameter", alias($._word, $.type_variable)),
        ">",
        "=",
        field("member", $.function_signature),
        "end",
      ),

    function_signature: ($) =>
      seq(
        "fun",
        field("name", $._value_name),
        field("parameters", alias($._typed_parameters, $.parameters)),
        ":",
        field("return_type", $.type_expression),
      ),

    // Only the unqualified Eq constraint can omit its implementing function.
    implementation_declaration: ($) => {
      const target = seq(
        "for",
        field("target", $.type_expression),
        optional(field("where", $.where_clause)),
      );
      const provider = seq("=", field("provider", $._value_name));
      const equality = alias($._equality, $.constraint_name);
      const other = alias($._other_constraint, $.constraint_name);
      return seq(
        "implement",
        choice(
          seq(field("constraint", equality), target, optional(provider)),
          seq(field("constraint", other), target, provider),
        ),
      );
    },

    foreign_effect_declaration: ($) =>
      seq("foreign", "effect", field("name", alias($._upper, $.effect_identifier))),

    foreign_function_declaration: ($) => seq("foreign", ...signature($)),

    // In type positions only '>' is expected, so List<List<a>>=x needs
    // neither a special >= token nor an external scanner to split one.
    type_expression: ($) => choice($.named_type, alias($._word, $.type_variable), $.function_type),

    named_type: ($) =>
      seq(upperName($, $.type_identifier), optional(field("arguments", $.type_arguments))),

    type_arguments: ($) => seq("<", commaSep1($.type_expression), ">"),

    function_type: ($) =>
      seq(
        field("parameters", $.parameter_types),
        optional(field("uses", $.uses_clause)),
        "->",
        field("return_type", $.type_expression),
      ),

    parameter_types: ($) => seq("(", commaSep($.type_expression), ")"),
    uses_clause: ($) => seq("uses", commaSep1($._requirement)),
    _requirement: ($) => choice($.effect_name, alias($._word, $.effect_variable)),
    effect_name: ($) => upperName($, $.effect_identifier),

    constraint_name: ($) => choice($._equality, $._other_constraint),
    _equality: ($) => field("name", alias("Eq", $.constraint_identifier)),
    _other_constraint: ($) =>
      choice(
        field("name", alias($._upper, $.constraint_identifier)),
        qualified($, alias($._next_upper, $.constraint_identifier), choice($._upper, "Eq")),
      ),

    where_clause: ($) => seq("where", commaSep1(choice($.type_constraint, $.effect_bound))),

    type_constraint: ($) =>
      seq(
        field("variable", alias($._word, $.type_variable)),
        ":",
        field("constraint", $.constraint_name),
      ),

    effect_bound: ($) =>
      seq(
        field("variable", alias($._word, $.effect_variable)),
        "fits",
        "(",
        commaSep($._requirement),
        ")",
      ),

    // Separate comparisons and pipelines from arithmetic: comparisons don't
    // chain and x |> f() + 1 needs parentheses around the pipeline.
    expression: ($) => choice($.logical_expression, $._comparison),

    logical_expression: ($) =>
      choice(binary($.expression, "or", PREC.or), binary($.expression, "and", PREC.and)),

    _comparison: ($) => choice($.comparison_expression, $._pipeline),
    comparison_expression: ($) =>
      binary($._pipeline, choice("==", "/=", "<", "<=", ">", ">="), PREC.comparison),

    _pipeline: ($) => choice($.pipe_expression, $._operand),
    pipe_expression: ($) =>
      prec.left(PREC.pipe, seq(field("value", $._pipeline), "|>", field("call", $._pipe_call))),
    _pipe_call: ($) =>
      choice($.call_expression, alias($._grouped_call, $.parenthesized_expression)),
    _grouped_call: ($) => seq("(", $._pipe_call, ")"),

    _operand: ($) =>
      choice(
        $.binary_expression,
        $.unary_expression,
        $.if_expression,
        $.let_expression,
        $.lambda_expression,
        $._constructor,
        $._primary,
      ),

    binary_expression: ($) =>
      choice(
        binary($._operand, choice("::", "++"), PREC.list, prec.right),
        binary($._operand, "<>", PREC.concat, prec.right),
        binary($._operand, choice("+", "-"), PREC.add),
        binary($._operand, choice("*", "/", "div", "mod"), PREC.multiply),
        binary($._operand, "^", PREC.power, prec.right),
      ),

    unary_expression: ($) =>
      choice(
        prec.right(PREC.not, seq(field("operator", "not"), field("operand", $._comparison))),
        prec.right(PREC.negate, seq(field("operator", "-"), field("operand", $._operand))),
      ),

    _primary: ($) =>
      choice(
        $._value_name,
        $.qualified_identifier,
        $.integer,
        $.decimal,
        $.float,
        $.string,
        $.multiline_string,
        $.character,
        $.list_expression,
        $.parenthesized_expression,
        $.match_expression,
        $.handle_expression,
        $.call_expression,
        $.update_expression,
        $.field_expression,
      ),

    parenthesized_expression: ($) => seq("(", $.expression, ")"),
    list_expression: ($) => seq("[", commaSep($.expression), "]"),

    // An uppercase name immediately before a dot is always a module.
    // A dot after a value (including a qualified one) reads a field.
    field_expression: ($) =>
      seq(field("value", $._primary), dot, field("field", alias($._next_lower, $.identifier))),

    call_expression: ($) =>
      choice(
        seq(field("function", $._primary), field("arguments", $.arguments)),
        seq(
          field("function", $._constructor),
          field("arguments", alias($._constructor_arguments, $.arguments)),
        ),
      ),

    arguments: ($) =>
      seq("(", withNamed(choice($.expression, $.field_argument), $.named_argument), ")"),
    _constructor_arguments: ($) => seq("(", commaSep(choice($.expression, $.field_argument)), ")"),

    named_argument: ($) =>
      seq(
        "~",
        field("name", alias($._next_lower, $.identifier)),
        optional(seq("=", field("value", $.expression))),
      ),

    field_argument: ($) => seq(field("name", $._identifier), "=", field("value", $.expression)),

    update_expression: ($) =>
      seq(
        field("constructor", $._update_constructor),
        "(",
        "..",
        field("source", $.expression),
        ",",
        commaSep1(field("change", choice($.expression, $.field_argument))),
        ")",
      ),
    _update_constructor: ($) =>
      choice($._constructor, alias($._grouped_constructor, $.parenthesized_expression)),
    _grouped_constructor: ($) => seq("(", $._update_constructor, ")"),

    if_expression: ($) =>
      prec.right(
        seq(
          "if",
          field("condition", $.expression),
          "then",
          field("consequence", $.expression),
          "else",
          field("alternative", $.expression),
        ),
      ),

    lambda_expression: ($) =>
      prec.right(
        seq(
          "fn",
          field("parameters", alias($._lambda_parameters, $.parameters)),
          "->",
          field("body", $.expression),
        ),
      ),
    _lambda_parameters: ($) => seq("(", commaSep($.parameter), ")"),

    let_expression: ($) =>
      prec.right(
        seq(
          "let",
          repeat1(
            choice(
              $.value_declaration,
              $.function_declaration,
              $.pattern_binding,
              $.fallible_binding,
            ),
          ),
          "in",
          field("body", $.expression),
        ),
      ),

    pattern_binding: ($) =>
      seq(
        field("pattern", choice($.constructor_pattern, alias($._binding_cons, $.cons_pattern))),
        "=",
        field("body", $.expression),
      ),
    _binding_cons: ($) => seq(field("head", $.constructor_pattern), "::", field("tail", $.pattern)),

    // Elsewhere `<-` lexes as comparison followed by unary minus.
    fallible_binding: ($) =>
      seq(field("pattern", $.constructor_pattern), "<-", field("body", $.expression)),

    match_expression: ($) =>
      seq("match", field("subject", $.expression), "with", repeat1($.match_branch), "end"),

    match_branch: ($) => seq("|", field("pattern", $.pattern), "->", field("body", $.expression)),

    handle_expression: ($) =>
      seq(
        "handle",
        field("target", $.expression),
        "with",
        optional(field("state", $.handler_state)),
        repeat1($.handler_branch),
        "end",
      ),

    handler_state: ($) => seq(field("name", $._identifier), "=", field("value", $.expression)),

    handler_branch: ($) =>
      seq(
        "|",
        field("operation", choice($._value_name, $.qualified_identifier)),
        field("parameters", $.handler_parameters),
        "->",
        field("body", $.expression),
      ),
    handler_parameters: ($) => seq("(", commaSep(choice($._identifier, $.wildcard)), ")"),

    pattern: ($) => choice($._pattern_head, $.cons_pattern),
    _pattern_head: ($) =>
      choice(
        $.wildcard,
        $._identifier,
        $.constructor_pattern,
        $.list_pattern,
        $.parenthesized_pattern,
        $.integer,
        $.negative_integer_pattern,
        $.string,
        $.multiline_string,
        $.character,
        $.prefix_pattern,
      ),
    cons_pattern: ($) => seq(field("head", $._pattern_head), "::", field("tail", $.pattern)),
    list_pattern: ($) => seq("[", commaSep($.pattern), "]"),
    parenthesized_pattern: ($) => seq("(", $.pattern, ")"),
    negative_integer_pattern: ($) => seq("-", $.integer),
    prefix_pattern: ($) =>
      seq(
        field("prefix", choice($.string, $.multiline_string, $.parenthesized_pattern)),
        "<>",
        field("rest", choice($._identifier, $.wildcard)),
      ),

    constructor_pattern: ($) =>
      seq(field("constructor", $._constructor), optional(field("arguments", $.pattern_arguments))),
    pattern_arguments: ($) => seq("(", commaSep1(choice($.pattern, $.field_pattern)), ")"),
    field_pattern: ($) => seq(field("name", $._identifier), "=", field("pattern", $.pattern)),

    // Keep '?' in the range of a predicate name, but match its stem with
    // the usual word token so that a keyword can't be made into a name.
    _word: (_) => lower,
    _identifier: ($) => choice(alias($._word, $.identifier), alias(privateName, $.identifier)),
    predicate_identifier: ($) => seq(choice($._word, privateName), token.immediate("?")),
    _value_name: ($) => choice($._identifier, $.predicate_identifier),
    wildcard: (_) => "_",
    _upper: (_) => upper,
    _next_upper: (_) => token.immediate(upper),
    _next_lower: (_) => token.immediate(choice(lower, privateName)),
    _constructor: ($) => choice(alias($._upper, $.constructor_identifier), $.qualified_constructor),
    qualified_constructor: ($) => qualified($, alias($._next_upper, $.constructor_identifier)),
    qualified_identifier: ($) =>
      qualified(
        $,
        choice(
          alias($._next_lower, $.identifier),
          alias(token.immediate(seq(choice(lower, privateName), "?")), $.predicate_identifier),
        ),
      ),

    integer: (_) =>
      token(
        choice(digits, /0b[01](_?[01])*/, /0o[0-7](_?[0-7])*/, /0x[0-9a-fA-F](_?[0-9a-fA-F])*/),
      ),
    decimal: (_) => token(decimal),
    float: (_) => token(seq(choice(digits, decimal), "f64")),

    string: ($) =>
      seq('"', stringBody(/[^"\\$#{\x00-\x1f\x7f]/, $.escape_sequence), token.immediate('"')),
    escape_sequence: (_) => token.immediate(/\\([ntr"\\]|u\{[a-fA-F0-9]{1,6}\})/),

    multiline_string: ($) =>
      seq(
        '"""',
        token.immediate(/[ \t]*\r?\n/),
        stringBody(/[^"\\$#{]/, choice($.escape_sequence, token.immediate(/"{1,2}/))),
        token.immediate('"""'),
      ),

    character: ($) =>
      seq(
        "'",
        choice(
          token.immediate(prec(1, /[^'\\\x00-\x1f\x7f]/)),
          alias(token.immediate(/\\([ntr'\\]|u\{[a-fA-F0-9]{1,6}\})/), $.escape_sequence),
        ),
        token.immediate("'"),
      ),

    doc_comment: (_) => /##( [^\r\n]*)?/,
    comment: (_) => /#([^#\r\n][^\r\n]*|##[^\r\n]*)?/,
  },
});

/**
 * Midnite rejects `${` and `#{` rather than interpolating. A run of #/$
 * can end a chunk or precede ordinary text, but not a literal opening brace.
 * Don't allow adjacent chunks: that would let the lexer split at the brace.
 *
 * @param {RegExp} ordinary
 * @param {Rule} separator
 */
function stringBody(ordinary, separator) {
  const sigils = /[#$]+/;
  const text = token.immediate(
    prec(
      1,
      choice(sigils, seq(repeat1(choice("{", seq(optional(sigils), ordinary))), optional(sigils))),
    ),
  );
  return seq(optional(text), repeat(seq(separator, optional(text))));
}

/** @param {RuleOrLiteral} rule */
function commaSep1(rule) {
  return seq(rule, repeat(seq(",", rule)));
}

/** @param {RuleOrLiteral} rule */
function commaSep(rule) {
  return optional(commaSep1(rule));
}

/**
 * @param {Rule} positional
 * @param {Rule} named
 */
function withNamed(positional, named) {
  return optional(
    choice(seq(commaSep1(positional), optional(seq(",", commaSep1(named)))), commaSep1(named)),
  );
}

/**
 * @param {Rule} operand
 * @param {RuleOrLiteral} operator
 * @param {PrecedenceValue} precedence
 * @param {typeof prec.left | typeof prec.right} [associate]
 */
function binary(operand, operator, precedence, associate = prec.left) {
  return associate(
    precedence,
    seq(field("left", operand), field("operator", operator), field("right", operand)),
  );
}

/**
 * @param {GrammarSymbols<string>} $
 * @param {Rule} name
 * @param {Rule} [first]
 */
function qualified($, name, first = $._upper) {
  return seq(
    field("module", alias(first, $.module_identifier)),
    dot,
    repeat(seq(field("module", alias($._next_upper, $.module_identifier)), dot)),
    field("name", name),
  );
}

/**
 * @param {GrammarSymbols<string>} $
 * @param {SymbolRule<string>} kind
 */
function upperName($, kind) {
  return choice(field("name", alias($._upper, kind)), qualified($, alias($._next_upper, kind)));
}
