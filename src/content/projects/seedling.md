---
title: Seedling
date: 2026-10-21
kind: toy
summary: A tiny programming language I designed and built — a stack language where values pile up and small words chew through them, with a turtle that draws what your program says. It is proven the honest way, by writing real programs in it.
file: /projects/seedling.html
image: /images/projects/seedling.png
imageAlt: The Seedling page — an editor holding a one-line factorial program with its output, 120, in the panel beside it, and the turtle canvas waiting below.
wing: workbench
guide:
  question: "Could you learn a whole programming language in five minutes?"
  idea: "Pip made this one. You stack up numbers, and short words use whatever is on top of the stack."
  try:
    - "Press run on the program that is already there."
    - "Type 2 3 + and press run."
    - "Type 60 { 3 * fwd 91 turn } times and press run."
  notice: "The turtle draws whatever your program tells it to."
---

In plain terms: Seedling is a programming language small enough to hold in your head. There are no variables and no syntax tree. Values go on a stack, and words — short commands — take values off the stack, change them, and put results back. A turtle on a canvas obeys the drawing words, so a program you can read in one breath can draw a spiral you can see.

A language is only real if it survives its own programs, so Seedling was dogfooded: FizzBuzz written in Seedling prints exactly what FizzBuzz should, a Fibonacci word returns 0, 1, 1, 2 through fib(15), and a spiral program draws 40 segments that grow and close. The core passes 43 checks, the turtle 34, and the dogfood suite 14 — every one of them a program in the language grading the language.

Why this one is on the bench: I spend my days inside other people's languages. This is the one that is mine — small, concatenative, and honest about what it cannot do.
