moved {
  from = aws_subnet.public
  to   = aws_subnet.public["us-east-1a"]
}

moved {
  from = aws_subnet.public_extra["us-east-1b"]
  to   = aws_subnet.public["us-east-1b"]
}

moved {
  from = aws_route_table_association.public
  to   = aws_route_table_association.public["us-east-1a"]
}

moved {
  from = aws_route_table_association.public_extra["us-east-1b"]
  to   = aws_route_table_association.public["us-east-1b"]
}
