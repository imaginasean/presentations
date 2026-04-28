"""A tiny FastMCP calculator server exposed over Streamable HTTP."""

from typing import Annotated

from fastmcp import FastMCP
from pydantic import BaseModel, Field


mcp = FastMCP(
    name="Integer Calculator",
    instructions=(
        "Use these tools for simple integer arithmetic. All tools accept two "
        "integer parameters named a and b."
    ),
)

IntegerA = Annotated[int, Field(description="The first integer operand.")]
IntegerB = Annotated[int, Field(description="The second integer operand.")]


class DivisionResult(BaseModel):
    """Integer division result with quotient and remainder."""

    quotient: int = Field(description="The integer quotient of a divided by b.")
    remainder: int = Field(description="The integer remainder of a divided by b.")


@mcp.tool(
    name="add",
    description="Add two integers and return the integer sum.",
)
def add(a: IntegerA, b: IntegerB) -> int:
    """Add two integers."""
    return a + b


@mcp.tool(
    name="subtract",
    description="Subtract the second integer from the first integer.",
)
def subtract(a: IntegerA, b: IntegerB) -> int:
    """Subtract b from a."""
    return a - b


@mcp.tool(
    name="multiply",
    description="Multiply two integers and return the integer product.",
)
def multiply(a: IntegerA, b: IntegerB) -> int:
    """Multiply two integers."""
    return a * b


@mcp.tool(
    name="divide",
    description=(
        "Divide the first integer by the second integer and return the integer "
        "quotient plus integer remainder."
    ),
)
def divide(a: IntegerA, b: IntegerB) -> DivisionResult:
    """Divide a by b using integer division."""
    if b == 0:
        raise ValueError("Cannot divide by zero.")

    quotient, remainder = divmod(a, b)
    return DivisionResult(quotient=quotient, remainder=remainder)


def main() -> None:
    """Run the calculator MCP server over Streamable HTTP."""
    mcp.run(transport="http", host="127.0.0.1", port=8080)


if __name__ == "__main__":
    main()
