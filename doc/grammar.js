/// <reference types="tree-sitter-cli/dsl" />
// @ts-check
import midnite, { contextualNames, signature } from "../grammar.js";

const numberTypes = ["Int", "Dec", "Float"];

// A fence from the editor contains a signature, a numeric literal's type
// or a block of examples. Only this grammar has layout rules.
export default grammar(midnite, {
  name: "midnite_doc",
  extras: ($) => [/[ \t\r]/, $._line_break, $.doc_comment, $.comment],
  conflicts: ($, rules) => [...rules, [$._literal_type, $._upper]],
  rules: {
    source_file: ($) =>
      choice(
        $.examples,
        seq(alias($._literal_type, $.named_type), optional($._break)),
        $.module_declaration,
        $.import_declaration,
        $.foreign_effect_declaration,
        $.foreign_function_declaration,
        $.effect_declaration,
        $.function_signature,
        alias($._value_signature, $.value_declaration),
        seq(
          choice($.type_declaration, $.constraint_declaration),
          repeat($.implementation_declaration),
        ),
      ),

    // When an example can end, _break wins a tie. An indented continuation
    // makes _line_break longer, so it stays whitespace. Both yield to the
    // newline inside a multiline string.
    examples: ($) => seq($.expression, repeat(seq($._break, $.expression)), optional($._break)),
    _break: (_) => token(prec(-1, /\n(\r?\n)*/)),
    _line_break: (_) => token(prec(-1, /\n(\r?\n)*[ \t]*/)),

    // Prefer a type only when it's the whole hover. A name like Dec can
    // also start a qualified call or be the first of several examples.
    _upper: (_) => choice(midnite.grammar.rules._upper, ...numberTypes),
    _literal_type: ($) =>
      prec.dynamic(1, field("name", alias(choice(...numberTypes), $.type_identifier))),

    // Declaration keywords can also begin calls in a block of examples.
    _value_name: ($) =>
      choice(
        $._identifier,
        alias(choice(...contextualNames), $.identifier),
        $.predicate_identifier,
      ),
    predicate_identifier: (_) =>
      choice(
        midnite.grammar.rules.predicate_identifier,
        seq(choice(...contextualNames), token.immediate("?")),
      ),

    module_declaration: ($) => seq("module", field("name", $.module_name)),
    function_signature: ($) => seq(...signature($)),
    _value_signature: ($) =>
      seq(
        field("name", choice($._value_name, alias($._upper, $.constructor_identifier))),
        $._annotation,
        optional(field("where", $.where_clause)),
      ),
    type_declaration: ($) =>
      choice(
        midnite.grammar.rules.type_declaration,
        seq(
          "type",
          field("name", alias($._upper, $.type_identifier)),
          optional(field("parameters", $.type_parameters)),
        ),
      ),
    implementation_declaration: ($) =>
      seq(
        "implement",
        field("constraint", $.constraint_name),
        "for",
        field("target", $.type_expression),
        optional(field("where", $.where_clause)),
        optional(seq("=", field("provider", $._value_name))),
      ),
  },
});
