; Only adjacent ## lines document a declaration. Keep ordinary comments out
; of tags and strip just the marker, preserving indentation in examples.
((doc_comment)* @doc
 . (module_declaration name: (module_name) @name) @definition.module
 (#select-adjacent! @doc @definition.module)
 (#strip! @doc "^## ?"))

; The declaration supertype excludes let-bound values. Named functions
; below are indexed in both top-level and local scopes.
((doc_comment)* @doc
 . (declaration/value_declaration name: (identifier) @name) @definition.constant
 (#select-adjacent! @doc @definition.constant)
 (#strip! @doc "^## ?"))

((doc_comment)* @doc
 . [
   (function_declaration name: (_) @name)
   (foreign_function_declaration name: (_) @name)
   (function_signature name: (_) @name)
 ] @definition.function
 (#select-adjacent! @doc @definition.function)
 (#strip! @doc "^## ?"))

((doc_comment)* @doc
 . (type_declaration name: (type_identifier) @name) @definition.type
 (#select-adjacent! @doc @definition.type)
 (#strip! @doc "^## ?"))

(constructor_declaration name: (constructor_identifier) @name) @definition.constructor

((doc_comment)* @doc
 . [
   (effect_declaration name: (effect_identifier) @name)
   (foreign_effect_declaration name: (effect_identifier) @name)
 ] @definition.effect
 (#select-adjacent! @doc @definition.effect)
 (#strip! @doc "^## ?"))

((doc_comment)* @doc
 . (constraint_declaration name: (constraint_identifier) @name) @definition.interface
 (#select-adjacent! @doc @definition.interface)
 (#strip! @doc "^## ?"))

; Imports refer to whole module paths. For qualified uses, index the final
; name so a reference to Geometry.Point matches the definition of Point.
(import_declaration module: (module_name) @name) @reference.module
(named_type name: (type_identifier) @name) @reference.type
(effect_name name: (effect_identifier) @name) @reference.effect
(type_constraint
  constraint: (constraint_name
    name: (constraint_identifier) @name)) @reference.interface
(implementation_declaration
  constraint: (constraint_name
    name: (constraint_identifier) @name)) @reference.implementation
(implementation_declaration provider: (_) @name) @reference.function

; A constructor may be used bare, applied, updated or matched in a pattern.
; Tree-sitter tags gives the earlier definition priority for the same name.
(constructor_identifier) @name @reference.constructor

(call_expression
  function: [
    (identifier) @name
    (predicate_identifier) @name
    (qualified_identifier name: (_) @name)
    (field_expression field: (identifier) @name)
    (parenthesized_expression [
      (identifier) @name
      (predicate_identifier) @name
      (qualified_identifier name: (_) @name)
      (field_expression field: (identifier) @name)
    ])
  ]) @reference.call

(handler_branch
  operation: [
    (identifier) @name
    (predicate_identifier) @name
    (qualified_identifier name: (_) @name)
  ]) @reference.function

; Predicates passed as values are unambiguously functions. An ordinary
; identifier passed as a value might instead be a variable or constant.
(expression/predicate_identifier) @name @reference.function
(expression/qualified_identifier name: (predicate_identifier) @name) @reference.function
